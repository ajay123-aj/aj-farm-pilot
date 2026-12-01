import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/**
 * iPhone / iPad home-screen icon, rendered from src/app/icon.svg (the one logo file).
 * iOS rounds the corners itself, so the SVG is drawn slightly larger to fill the square
 * edge to edge instead of showing its own rounded corners.
 */
export default async function AppleIcon() {
  const svg = await readFile(join(process.cwd(), "src/app/icon.svg"));
  const src = `data:image/svg+xml;base64,${svg.toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#15803d" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} width={212} height={212} style={{ margin: -16 }} alt="" />
      </div>
    ),
    size,
  );
}
