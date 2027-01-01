import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// The card shown when the New Year page is shared on WhatsApp or social.
export const alt = "Happy New Year 2027 from AceVolumes";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OgImage() {
  const archivo = await readFile(join(process.cwd(), "public/fonts/archivo-700.ttf"));
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#15130f",
          color: "#f6efe3",
          padding: "56px 64px",
          fontFamily: "Archivo",
          letterSpacing: "-0.035em",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 76 }}>
          <span>Happy New Year</span>
          <span style={{ fontSize: 32, color: "#d8cdb9" }}>AceVolumes</span>
        </div>
        <div style={{ display: "flex", fontSize: 440, lineHeight: 0.8, color: "#f0c987" }}>2027</div>
      </div>
    ),
    { ...size, fonts: [{ name: "Archivo", data: archivo, weight: 700, style: "normal" }] },
  );
}
