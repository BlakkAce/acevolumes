import { ImageResponse } from "next/og";
import { SITE } from "@/lib/seo";

// Site-wide social card (1200x630): warm white, near-black type, gold accent.
// Next attaches it automatically to every page's opengraph/twitter metadata.
export const alt = "AceVolumes: digital systems that make results easier";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          justifyContent: "space-between",
          background: "linear-gradient(135deg, #fbf9f5 0%, #f1e3c6 100%)",
          padding: 72,
          color: "#15130f",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 18,
            fontSize: 34,
            letterSpacing: "0.32em",
            color: "#84550c",
          }}
        >
          <div
            style={{
              width: 56,
              height: 10,
              background: "#84550c",
              borderRadius: 5,
            }}
          />
          ACEVOLUMES
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ display: "flex", fontSize: 58, fontWeight: 800, lineHeight: 1.08 }}>
            Digital systems that
          </div>
          <div style={{ display: "flex", fontSize: 58, fontWeight: 800, lineHeight: 1.08, color: "#84550c" }}>
            make results easier.
          </div>
          <div style={{ display: "flex", fontSize: 30, opacity: 0.75 }}>
            Web design · E-commerce · Branding · Marketing · Software
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 26, opacity: 0.6 }}>
          {SITE.replace("https://", "")} · Lagos · clients worldwide since 2016
        </div>
      </div>
    ),
    size,
  );
}
