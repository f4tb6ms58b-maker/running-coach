/** What is printed on the watch's layers. An example, not anyone's data. */
const SIZE = 1024;
const BLUE = "#1a3acb", BIB = "#ffd23f";

function disc(draw: (c: CanvasRenderingContext2D) => void, fill: string): HTMLCanvasElement {
  const el = document.createElement("canvas");
  el.width = el.height = SIZE;
  const c = el.getContext("2d")!;
  c.fillStyle = fill;
  c.fillRect(0, 0, SIZE, SIZE);
  c.textAlign = "center";
  c.direction = "rtl";
  draw(c);
  return el;
}

/** The screen: an example workout, drawn like the Today screen. */
export const screenFace = () =>
  disc((c) => {
    c.fillStyle = "#fff";
    c.font = '700 210px Karantina, "IBM Plex Sans Hebrew", sans-serif';
    c.fillText("פארטלק", 512, 350);
    // 7 × 400 m between a warm-up and a cool-down
    const bars: [number, number, string][] = [[96, 40, "#8fa2f0"]];
    for (let i = 0; i < 7; i++) bars.push([42, 150, BIB], [26, 40, "#8fa2f0"]);
    bars.push([80, 40, "#8fa2f0"]);
    const total = bars.reduce((t, b) => t + b[0] + 8, -8);
    let x = 512 + total / 2;
    for (const [w, h, color] of bars) {
      c.fillStyle = color;
      c.fillRect(x - w, 610 - h, w, h);
      x -= w + 8;
    }
    c.fillStyle = "#fff";
    c.font = '700 170px "Barlow Condensed", sans-serif';
    c.direction = "ltr";
    c.fillText("4:50–5:25", 512, 790);
    c.direction = "rtl";
    c.fillStyle = "#b9c5ff";
    c.font = '600 58px "IBM Plex Sans Hebrew", sans-serif';
    c.fillText('דק\' לק"מ', 512, 875);
  }, "#0a1a66");

/** The board: fitness and fatigue as two traces running between the chips. */
export const boardFace = () =>
  disc((c) => {
    c.lineCap = "round";
    c.lineJoin = "round";
    c.strokeStyle = "rgba(255,255,255,0.16)";
    c.lineWidth = 6;
    for (let i = 0; i < 9; i++) {
      const y = 130 + i * 95;
      c.beginPath();
      c.moveTo(60, y);
      c.lineTo(300 + (i % 3) * 60, y);
      c.lineTo(350 + (i % 3) * 60, y + (i % 2 ? 50 : -50));
      c.lineTo(970, y + (i % 2 ? 50 : -50));
      c.stroke();
    }
    const trace = (color: string, width: number, at: (t: number) => number) => {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      for (let i = 0; i <= 120; i++) c.lineTo(110 + i * 6.7, at(i / 120));
      c.stroke();
    };
    trace(BIB, 20, (t) => 560 - 170 * t - 70 * Math.sin(t * 19) * (1 - t * 0.4));
    trace("#fff", 26, (t) => 610 - 210 * t);
  }, BLUE);

/** The back: the optical sensor. */
export const backFace = () =>
  disc((c) => {
    c.fillStyle = "#0a1a66";
    c.beginPath();
    c.arc(512, 512, 270, 0, 7);
    c.fill();
    c.fillStyle = BIB;
    for (let i = 0; i < 3; i++) {
      const t = (i / 3) * Math.PI * 2 - Math.PI / 2;
      c.beginPath();
      c.arc(512 + Math.cos(t) * 135, 512 + Math.sin(t) * 135, 58, 0, 7);
      c.fill();
    }
    c.fillStyle = "#fff";
    c.beginPath();
    c.arc(512, 512, 44, 0, 7);
    c.fill();
  }, "#aebbf0");
