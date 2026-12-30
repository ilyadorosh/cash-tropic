const W = 1080;
const H = 1350;
const FACE = `800 %px "Arial Black", "Helvetica Neue", Inter, system-ui, sans-serif`;

/** Breaks words into lines, as large as they fit. */
function fit(c: CanvasRenderingContext2D, text: string, most: number) {
  for (let size = 104; ; size -= 6) {
    c.font = FACE.replace("%", String(size));
    const lines: string[] = [];
    let line = "";
    for (const word of text.trim().split(/\s+/)) {
      const longer = line ? `${line} ${word}` : word;
      if (line && c.measureText(longer).width > W - 110) {
        lines.push(line);
        line = word;
      } else line = longer;
    }
    if (line) lines.push(line);
    const widest = Math.max(0, ...lines.map((l) => c.measureText(l).width));
    const tall = lines.length * size * 1.08;
    if ((tall <= most && widest <= W - 90) || size <= 32)
      return { lines, size, tall };
  }
}

/** A picture of the game with your words on top and its answer below. */
export function drawPostcard(
  card: HTMLCanvasElement,
  picture: HTMLCanvasElement,
  top: string,
  bottom: string,
) {
  card.width = W;
  card.height = H;
  const c = card.getContext("2d")!;
  const k = Math.max(W / picture.width, H / picture.height);
  const w = picture.width * k;
  const h = picture.height * k;
  c.drawImage(picture, (W - w) / 2, (H - h) / 2, w, h);
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  c.lineJoin = "round";

  const write = (text: string, at: "top" | "bottom") => {
    if (!text.trim()) return;
    const { lines, size, tall } = fit(c, text, H * 0.3);
    let y = at === "top" ? 60 + size * 0.86 : H - 96 - tall + size * 0.86;
    c.lineWidth = size * 0.17;
    c.strokeStyle = "#0c0a14";
    c.fillStyle = "#fff";
    for (const line of lines) {
      c.strokeText(line, W / 2, y);
      c.fillText(line, W / 2, y);
      y += size * 1.08;
    }
  };
  write(top, "top");
  write(bottom, "bottom");

  c.font = `600 30px Inter, system-ui, sans-serif`;
  c.lineWidth = 6;
  c.strokeText("actinlove.com", W / 2, H - 36);
  c.fillText("actinlove.com", W / 2, H - 36);
}

/** WebGL forgets its picture, so call this right after drawing. */
export function keepPicture(from: HTMLCanvasElement) {
  const copy = document.createElement("canvas");
  copy.width = from.width;
  copy.height = from.height;
  copy.getContext("2d")!.drawImage(from, 0, 0);
  return copy;
}
