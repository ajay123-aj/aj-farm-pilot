import Image from "next/image";
import icon from "./icon.svg";

/**
 * AJ Farm logo. src/app/icon.svg is the single source: Next.js also serves it as the
 * favicon, and apple-icon.tsx turns it into the iPhone home-screen icon.
 * To change the logo everywhere, edit only icon.svg.
 */
export function LogoTile({ size = 36, className = "" }: { size?: number; className?: string }) {
  return (
    <Image
      src={icon}
      alt="AJ Farm"
      width={size}
      height={size}
      priority
      unoptimized
      className={`shrink-0 ${className}`}
      style={{ filter: "drop-shadow(0 6px 10px rgba(21, 128, 61, .35))" }}
    />
  );
}
