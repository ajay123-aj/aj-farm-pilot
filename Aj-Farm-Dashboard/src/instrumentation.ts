/**
 * Runs once when the Next.js server starts.
 * Connects to every board right away, so activity history (src/lib/recorder.ts) is recorded
 * from server start, not only after someone opens the dashboard.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startRecording } = await import("./lib/start-recording");
  // Not awaited: the server must not wait for MySQL / the brokers before it can serve pages
  void startRecording();
}
