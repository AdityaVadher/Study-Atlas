import { ImageResponse } from "next/og";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "#e7f4f1",
          color: "#050807",
          display: "flex",
          flexDirection: "column",
          fontFamily: "Arial, sans-serif",
          height: "100%",
          justifyContent: "space-between",
          padding: 56,
          width: "100%",
        }}
      >
        <div style={{ alignItems: "center", display: "flex", gap: 22 }}>
          <div
            style={{
              alignItems: "center",
              background: "#050807",
              borderRadius: 36,
              display: "flex",
              height: 86,
              justifyContent: "center",
              width: 86,
            }}
          >
            <div style={{ background: "#ffffff", borderRadius: 999, height: 40, width: 40 }} />
            <div
              style={{
                background: "#050807",
                borderRadius: 999,
                height: 22,
                marginLeft: -31,
                width: 22,
              }}
            />
          </div>
          <div style={{ fontSize: 38, fontWeight: 800 }}>Study Atlas</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 86, fontWeight: 900, letterSpacing: -5, lineHeight: 0.92 }}>
            <span>Your study system,</span>
            <span>organized.</span>
          </div>
          <div style={{ color: "#536662", fontSize: 30, fontWeight: 700, lineHeight: 1.3, maxWidth: 850 }}>
            Notes, flashcards, PDFs, revision analytics, focus sessions, and AI generation in one workspace.
          </div>
        </div>
        <div style={{ display: "flex", gap: 14 }}>
          {["Analysis", "Study", "Calendar", "AI Studio"].map((label) => (
            <div
              key={label}
              style={{
                background: "#ffffff",
                border: "2px solid rgba(5, 8, 7, 0.12)",
                borderRadius: 999,
                fontSize: 24,
                fontWeight: 800,
                padding: "18px 26px",
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
