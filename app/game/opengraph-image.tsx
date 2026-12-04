import { ImageResponse } from "next/og";

export const alt = "Action in Love — Explore, Build, Play";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: 82,
        boxSizing: "border-box",
        color: "#f1f7e8",
        fontFamily: "sans-serif",
        background:
          "radial-gradient(ellipse at 72% 36%, #31551b 0%, #18240f 42%, #070b08 100%)",
      }}
    >
      <div
        style={{
          display: "flex",
          color: "#a4e34d",
          fontSize: 22,
          fontWeight: 700,
          letterSpacing: 7,
        }}
      >
        ACTION IN LOVE
      </div>
      <div
        style={{
          display: "flex",
          marginTop: 24,
          fontSize: 72,
          lineHeight: 1.05,
          fontWeight: 800,
        }}
      >
        Explore. Build. Play.
      </div>
      <div
        style={{
          display: "flex",
          marginTop: 22,
          color: "#d0e9b5",
          fontSize: 30,
        }}
      >
        2D worlds · 3D city · Kaivos 4D
      </div>
      <div
        style={{
          display: "flex",
          marginTop: 44,
          color: "#b3c2a5",
          fontSize: 20,
        }}
      >
        A living game world from Action in Love
      </div>
    </div>,
    size,
  );
}
