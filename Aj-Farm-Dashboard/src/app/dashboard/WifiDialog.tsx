"use client";

import { useBoardApi } from "./board-context";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { DeviceInfo, Snapshot, WifiNetwork } from "@/lib/types";
import { signal } from "./format";
import { Banner, toneColor, type Tone } from "./ui";

const SCAN_TIMEOUT_MS = 25_000;
const CONNECT_TIMEOUT_MS = 120_000;  // join (15 s) + MQTT check (25 s) + fallback rescan/reconnect
const FORGET_TIMEOUT_MS = 10_000;

type Kind = "scan" | "connect" | "forget";
type Job = {
  id: number;
  kind: Kind;
  ssid: string;
  prevResultAt: number | null;  // server timestamps: the job is done once a newer message arrives
  prevScanAt: number | null;
  error: string | null;
  timedOut: boolean;
};

const inputCls = "h-11 w-full rounded-lg border border-line bg-surface px-3 text-base text-ink outline-none focus:border-brand";

/** Header button: WiFi icon + network name. */
export function WifiButton({ info, online, onClick }: { info: DeviceInfo | null; online: boolean; onClick: () => void }) {
  const sig = online && info ? signal(info.wifi.rssi) : null;
  return (
    <button
      onClick={onClick}
      title="Board WiFi"
      className="flex h-10 w-10 max-w-52 shrink-0 items-center justify-center gap-2 rounded-xl border border-line font-medium hover:bg-surface-2 sm:h-9 sm:w-auto sm:justify-start sm:rounded-lg sm:px-3"
    >
      <WifiIcon bars={sig?.bars ?? 0} tone={sig?.tone ?? "idle"} />
      <span className="hidden truncate sm:inline">{online && info ? info.wifi.ssid : "WiFi"}</span>
    </button>
  );
}

export function WifiDialog({
  info, online, wifi, onClose, onUnauthorized,
}: {
  info: DeviceInfo | null;
  online: boolean;
  wifi: Snapshot["wifi"];
  onClose: () => void;
  onUnauthorized: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const jobId = useRef(0);
  const api = useBoardApi();
  const [job, setJob] = useState<Job | null>(null);
  const [picked, setPicked] = useState<string | null>(null);  // ssid, or "" for a hidden network
  const [hiddenSsid, setHiddenSsid] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  // Has the board answered the current job?
  const result = job && wifi.result && wifi.result.at !== job.prevResultAt && wifi.result.action === job.kind ? wifi.result : null;
  const scanArrived = job?.kind === "scan" && !!wifi.scan && wifi.scan.at !== job.prevScanAt;
  const done = !!job && (!!job.error || job.timedOut || !!result || scanArrived);
  const busy = !!job && !done;

  async function run(kind: Kind, body: object, ssid = "") {
    const id = ++jobId.current;
    setJob({ id, kind, ssid, prevResultAt: wifi.result?.at ?? null, prevScanAt: wifi.scan?.at ?? null, error: null, timedOut: false });
    const ms = kind === "scan" ? SCAN_TIMEOUT_MS : kind === "connect" ? CONNECT_TIMEOUT_MS : FORGET_TIMEOUT_MS;
    setTimeout(() => setJob((j) => (j && j.id === id ? { ...j, timedOut: true } : j)), ms);

    const fail = (error: string) => setJob((j) => (j && j.id === id ? { ...j, error } : j));
    try {
      const res = await fetch(api("/wifi"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: kind, ...body }),
      });
      if (res.status === 401) return onUnauthorized();
      if (!res.ok) {
        const { error } = (await res.json().catch(() => ({}))) as { error?: string };
        fail(error || `Request failed (${res.status})`);
      }
    } catch (e) {
      fail((e as Error).message);
    }
  }

  const scan = () => run("scan", {});
  const forget = (ssid: string) => run("forget", { ssid }, ssid);

  function connect(e: FormEvent) {
    e.preventDefault();
    const ssid = picked === "" ? hiddenSsid.trim() : picked;
    if (!ssid) return;
    run("connect", { ssid, password }, ssid);
    setPicked(null);
    setPassword("");
    setShowPass(false);
  }

  const pick = (ssid: string | null) => {
    setPicked(ssid);
    setPassword("");
    setShowPass(false);
  };

  // Scan as soon as the popup opens
  const autoScanned = useRef(false);
  useEffect(() => {
    if (autoScanned.current || !online) return;
    autoScanned.current = true;
    const t = setTimeout(scan, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  const current = online && info ? info.wifi.ssid : null;
  const saved = info?.wifi.saved ?? [];
  const builtin = info?.wifi.builtin ?? [];
  const knownFirmware = !!info?.wifi.builtin;  // firmware 1.5+ reports its network lists
  const networks = wifi.scan?.networks ?? [];
  const blocked = !online || busy;

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">Board WiFi</h2>
            <p className="truncate text-sm text-mute">
              {current ? <>Connected to <b className="text-ink">{current}</b> · {info!.wifi.rssi} dBm</> : "Board is offline"}
            </p>
          </div>
          <button onClick={() => ref.current?.close()} aria-label="Close" className="h-9 w-9 shrink-0 rounded-lg text-mute hover:bg-surface-2 hover:text-ink">✕</button>
        </div>

        <div className="space-y-5 overflow-y-auto px-5 py-4">
          {!knownFirmware && info && (
            <Banner tone="warn">Flash firmware 1.5 to the board to manage WiFi from here.</Banner>
          )}
          {!online && (
            <Banner tone="warn">The board must be online to scan or switch networks.</Banner>
          )}

          <JobStatus job={job} busy={busy} result={result} scanArrived={scanArrived} />

          {/* Known networks */}
          {knownFirmware && (
            <section>
              <h3 className="mb-2 text-sm font-medium text-mute">Known networks (tried automatically, strongest first)</h3>
              <ul className="divide-y divide-line rounded-xl border border-line">
                {[...saved.map((s) => ({ ssid: s, saved: true })), ...builtin.filter((b) => !saved.includes(b)).map((s) => ({ ssid: s, saved: false }))].map((n) => (
                  <li key={n.ssid} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="min-w-0 flex-1 truncate">{n.ssid}</span>
                    {n.ssid === current && <Tag tone="ok">Connected</Tag>}
                    {n.saved ? (
                      <button
                        onClick={() => forget(n.ssid)}
                        disabled={blocked}
                        className="h-8 rounded-md px-2 text-sm text-mute hover:bg-bad/10 hover:text-bad disabled:opacity-40"
                      >
                        Forget
                      </button>
                    ) : (
                      <Tag tone="idle">Built-in</Tag>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Scan list */}
          <section>
            <div className="mb-2 flex items-center justify-between gap-3">
              <h3 className="text-sm font-medium text-mute">Available networks</h3>
              <button
                onClick={scan}
                disabled={blocked || !knownFirmware}
                className="h-8 rounded-md border border-line px-3 text-sm font-medium hover:bg-surface-2 disabled:opacity-40"
              >
                {busy && job?.kind === "scan" ? "Scanning…" : "Scan"}
              </button>
            </div>

            {networks.length === 0 ? (
              <p className="rounded-xl bg-surface-2 px-4 py-6 text-center text-sm text-mute">
                {busy && job?.kind === "scan" ? "Scanning…" : "No scan yet. Press Scan."}
              </p>
            ) : (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {networks.map((n) => (
                  <NetworkRow
                    key={n.ssid}
                    n={n}
                    current={n.ssid === current}
                    open={picked === n.ssid}
                    disabled={blocked}
                    onToggle={() => pick(picked === n.ssid ? null : n.ssid)}
                  >
                    <ConnectForm
                      needsPassword={n.secure}
                      known={n.known}
                      password={password}
                      setPassword={setPassword}
                      showPass={showPass}
                      setShowPass={setShowPass}
                      disabled={blocked}
                      onSubmit={connect}
                      onCancel={() => pick(null)}
                    />
                  </NetworkRow>
                ))}
              </ul>
            )}

            {/* Hidden network */}
            <div className="mt-3">
              {picked === "" ? (
                <div className="rounded-xl border border-line p-3">
                  <label className="mb-1 block text-sm text-mute" htmlFor="hidden-ssid">Network name (SSID)</label>
                  <input id="hidden-ssid" value={hiddenSsid} onChange={(e) => setHiddenSsid(e.target.value)} maxLength={32} className={inputCls} autoFocus />
                  <ConnectForm
                    needsPassword
                    known={false}
                    password={password}
                    setPassword={setPassword}
                    showPass={showPass}
                    setShowPass={setShowPass}
                    disabled={blocked || !hiddenSsid.trim()}
                    onSubmit={connect}
                    onCancel={() => pick(null)}
                    optionalPassword
                  />
                </div>
              ) : (
                <button
                  onClick={() => pick("")}
                  disabled={blocked || !knownFirmware}
                  className="text-sm font-medium text-brand hover:underline disabled:opacity-40"
                >
                  + Join a hidden network
                </button>
              )}
            </div>
          </section>

          <p className="text-xs text-mute">
            The board drops offline for up to a minute while it switches. It keeps the new network only if it can reach the
            MQTT broker from there; otherwise it goes back to a known network and does not save it. 2.4 GHz networks only.
          </p>
        </div>
      </div>
    </dialog>
  );
}

function JobStatus({
  job, busy, result, scanArrived,
}: {
  job: Job | null;
  busy: boolean;
  result: Snapshot["wifi"]["result"];
  scanArrived: boolean;
}) {
  if (!job || (job.kind === "scan" && (busy || scanArrived))) return null;

  if (busy) {
    return (
      <p role="status" className="rounded-xl bg-surface-2 px-4 py-3 text-sm">
        {job.kind === "connect"
          ? <>Switching to <b>{job.ssid}</b>… The board is offline during the switch. This can take up to a minute.</>
          : <>Forgetting <b>{job.ssid}</b>…</>}
      </p>
    );
  }
  if (job.error) return <Banner tone="bad">{job.error}</Banner>;
  if (result) {
    if (result.ok) {
      return (
        <p role="status" className="rounded-xl border border-ok/30 bg-ok/10 px-4 py-3 text-sm">
          {result.action === "connect" ? <>Connected to <b>{result.ssid}</b> and saved on the board.</> : <><b>{result.ssid}</b> forgotten.</>}
        </p>
      );
    }
    return (
      <Banner tone="bad">
        {result.ssid ? <><b>{result.ssid}</b>: </> : null}{result.message}
        {result.action === "connect" ? ". The board is back on a known network." : ""}
      </Banner>
    );
  }
  if (job.timedOut) {
    return (
      <Banner tone="warn">
        {job.kind === "scan" ? "The board did not answer the scan." : "No answer from the board yet. It may still be switching networks. Check the status in a minute."}
      </Banner>
    );
  }
  return null;
}

function NetworkRow({
  n, current, open, disabled, onToggle, children,
}: {
  n: WifiNetwork;
  current: boolean;
  open: boolean;
  disabled: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const sig = signal(n.rssi);
  return (
    <li>
      <button
        onClick={onToggle}
        disabled={disabled || current}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-surface-2 disabled:cursor-default disabled:hover:bg-transparent"
      >
        <WifiIcon bars={sig.bars} tone={sig.tone} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{n.ssid}</span>
          <span className="block text-xs text-mute">{n.rssi} dBm · ch {n.channel}{n.secure ? "" : " · open"}</span>
        </span>
        {current ? <Tag tone="ok">Connected</Tag> : n.known ? <Tag tone="idle">Saved</Tag> : null}
        {n.secure && <LockIcon />}
      </button>
      {open && <div className="px-3 pb-3">{children}</div>}
    </li>
  );
}

function ConnectForm({
  needsPassword, known, optionalPassword, password, setPassword, showPass, setShowPass, disabled, onSubmit, onCancel,
}: {
  needsPassword: boolean;
  known: boolean;
  optionalPassword?: boolean;
  password: string;
  setPassword: (v: string) => void;
  showPass: boolean;
  setShowPass: (v: boolean) => void;
  disabled: boolean;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
}) {
  const passwordOk = !password || (password.length >= 8 && password.length <= 63);
  const mustType = needsPassword && !known && !optionalPassword;
  const canConnect = !disabled && passwordOk && (!mustType || !!password);

  return (
    <form onSubmit={onSubmit} className="mt-2 space-y-2">
      {needsPassword && (
        <div>
          <div className="relative">
            <input
              type={showPass ? "text" : "password"}
              aria-label="Password"
              placeholder={known ? "Leave empty to use the saved password" : optionalPassword ? "Password (empty if open)" : "Password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              maxLength={63}
              autoComplete="off"
              autoFocus={!optionalPassword}
              className={`${inputCls} pr-16`}
            />
            <button
              type="button"
              onClick={() => setShowPass(!showPass)}
              className="absolute inset-y-0 right-1 my-1 rounded-md px-2 text-sm text-mute hover:text-ink"
            >
              {showPass ? "Hide" : "Show"}
            </button>
          </div>
          {!passwordOk && <p className="mt-1 text-xs text-bad">WiFi passwords are 8 to 63 characters.</p>}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancel} className="h-10 rounded-lg border border-line font-medium hover:bg-surface-2">
          Cancel
        </button>
        <button
          type="submit"
          disabled={!canConnect}
          className="h-10 rounded-lg bg-brand font-medium text-brand-ink hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Connect
        </button>
      </div>
    </form>
  );
}

function Tag({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-xs font-medium" style={{ color: tone === "idle" ? undefined : toneColor[tone] }}>
      {children}
    </span>
  );
}

export function WifiIcon({ bars, tone }: { bars: number; tone: Tone }) {
  const on = (i: number) => (i <= bars ? toneColor[tone] : "var(--line)");
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" aria-hidden className="shrink-0">
      <path d="M2.5 9a14 14 0 0 1 19 0" stroke={on(4)} />
      <path d="M5.5 12.3a9.5 9.5 0 0 1 13 0" stroke={on(3)} />
      <path d="M8.6 15.6a5 5 0 0 1 6.8 0" stroke={on(2)} />
      <circle cx="12" cy="19" r="1.6" fill={on(1)} stroke="none" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-label="Secured" className="shrink-0 text-mute">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
