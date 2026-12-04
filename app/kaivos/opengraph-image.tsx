import { ImageResponse } from "next/og";

export const alt = "Kaivos — Play with the Fourth Dimension";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        overflow: "hidden",
        alignItems: "center",
        background:
          "radial-gradient(ellipse at 70% 40%, #183a60 0%, #091529 45%, #030711 100%)",
        color: "#ecf6ff",
        fontFamily: "sans-serif",
      }}
    >
      <div
        style={{
          position: "absolute",
          right: -60,
          top: -190,
          width: 690,
          height: 690,
          display: "flex",
          border: "3px solid rgba(102,255,204,.42)",
          borderRadius: "50%",
          transform: "rotate(-18deg) scaleX(.72)",
        }}
      />
      <div
        style={{
          position: "absolute",
          right: 40,
          top: 58,
          width: 440,
          height: 440,
          display: "flex",
          border: "2px solid rgba(85,170,255,.55)",
          borderRadius: "50%",
          transform: "rotate(25deg) scaleX(.58)",
        }}
      />
      <div
        style={{
          position: "absolute",
          right: 270,
          top: 225,
          width: 125,
          height: 125,
          display: "flex",
          border: "8px solid #ffcc33",
          borderRadius: "50%",
          boxShadow: "0 0 42px rgba(255,204,51,.45)",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 32,
          display: "flex",
          border: "1px solid rgba(160,205,255,.18)",
          borderRadius: 24,
        }}
      />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          marginLeft: 82,
          maxWidth: 690,
        }}
      >
        <div
          style={{
            color: "#66ffcc",
            fontSize: 22,
            letterSpacing: 8,
            fontWeight: 700,
          }}
        >
          ACTION IN LOVE · 4D GAME
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 24,
            color: "#ffffff",
            fontSize: 78,
            lineHeight: 1,
            fontWeight: 800,
            letterSpacing: 3,
          }}
        >
          KAIVOS
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 20,
            color: "#ffcc66",
            fontSize: 32,
            fontWeight: 600,
          }}
        >
          Play with the Fourth Dimension
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 18,
            color: "#a9c2de",
            fontSize: 20,
          }}
        >
          Drive · phase through walls · take portals · build
        </div>
      </div>
    </div>,
    size,
  );
}
