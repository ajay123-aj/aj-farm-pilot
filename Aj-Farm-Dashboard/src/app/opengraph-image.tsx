import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "AJ Farm Pilot: control farm lights and water pumps from your phone";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Share card for WhatsApp, Facebook, X, LinkedIn... (also used by every page without its own). */
export default async function OpenGraphImage() {
  const svg = await readFile(join(process.cwd(), "src/app/icon.svg"));
  const logo = `data:image/svg+xml;base64,${svg.toString("base64")}`;
  const chips = ["4 lights", "4 water pumps", "Soil moisture", "Tank level", "Power cut alerts"];
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
          padding: 64, color: "white", background: "linear-gradient(165deg, #0f3d26 0%, #1f6a3c 50%, #6fae3a 100%)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} width={84} height={84} alt="" style={{ borderRadius: 20 }} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 40, fontWeight: 700 }}>AJ Farm</span>
            <span style={{ fontSize: 26, color: "#b8f0c8" }}>Pilot</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <span style={{ fontSize: 30, color: "#b8f0c8" }}>Smart farm automation for Indian farms</span>
          <span style={{ fontSize: 72, fontWeight: 700, lineHeight: 1.05 }}>Your whole farm, in your pocket.</span>
        </div>
        <div style={{ display: "flex", gap: 14 }}>
          {chips.map((c) => (
            <span key={c} style={{ display: "flex", padding: "10px 20px", borderRadius: 999, background: "rgba(255,255,255,.14)", fontSize: 26 }}>{c}</span>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
