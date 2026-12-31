import { ImageResponse } from "next/og";

export const alt = "Meridian — From first brief to final sign-off.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        height: "100%",
        width: "100%",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "64px 80px",
        backgroundColor: "#eff8f5",
        color: "#0b2621",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "14px",
          fontSize: 40,
          fontWeight: 700,
          letterSpacing: "-0.03em",
        }}
      >
        <svg width="50" height="42" viewBox="0 0 32 26" fill="#006454">
          <path d="M0 24 9.5 2h5L5 24zm8.6 0 9.5-22h5L13.6 24zm8.6 0 7.3-17L32 24h-5.3l-2.2-5.3-2.2 5.3z" />
        </svg>
        Meridian
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div
          style={{
            display: "flex",
            fontSize: 84,
            fontWeight: 700,
            lineHeight: 1.1,
            letterSpacing: "-0.04em",
            maxWidth: 880,
          }}
        >
          From first brief to final sign-off.
        </div>
        <div style={{ fontSize: 30, color: "#385c55" }}>
          Projects, billable time and client approvals in one workspace.
        </div>
      </div>
      <div style={{ display: "flex", gap: 12 }}>
        {["Project planning", "Time and budgets", "Client review"].map((text, i) => (
          <div
            key={text}
            style={{
              display: "flex",
              width: "33%",
              padding: 18,
              fontSize: 23,
              borderRadius: 10,
              backgroundColor: ["#c1e2d8", "#c4dcef", "#f1ddbe"][i],
            }}
          >
            {text}
          </div>
        ))}
      </div>
    </div>,
    size,
  );
}
