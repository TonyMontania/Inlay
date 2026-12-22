// Dev only: generates a fake album so the viewer can be tested without real scans.
type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

async function mk(name: string, wMm: number, hMm: number, draw: Draw, k = 8): Promise<File> {
  const c = document.createElement("canvas");
  c.width = Math.round(wMm * k);
  c.height = Math.round(hMm * k);
  draw(c.getContext("2d")!, c.width, c.height);
  const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.9));
  return new File([blob], name, { type: "image/jpeg" });
}

function txt(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, col = "#fff", rot = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.fillStyle = col;
  g.font = `700 ${size}px sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(s, 0, 0);
  g.restore();
}

const art: Draw = (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, h);
  gr.addColorStop(0, "#1d3557");
  gr.addColorStop(1, "#e63946");
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#f1faee";
  g.beginPath();
  g.arc(w * 0.6, h * 0.45, Math.min(w, h) * 0.25, 0, 7);
  g.fill();
  txt(g, "NIGHT CITY", w / 2, h * 0.85, h * 0.09);
};

const COLORS = ["#e63946", "#2a9d8f", "#e9c46a", "#8338ec", "#fb8500", "#3a86ff"];

async function discFile(name: string, n: number) {
  return mk(name, 120, 120, (g, w, h) => {
    g.fillStyle = COLORS[n % COLORS.length];
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#1d3557";
    g.beginPath();
    g.arc(w / 2, h / 2, w * 0.35, 0, 7);
    g.fill();
    txt(g, "NIGHT CITY", w / 2, h * 0.2, 70);
    txt(g, `DISC ${n}`, w / 2, h * 0.8, 60);
  });
}

async function bookletFiles(pageW: number, pageH: number): Promise<File[]> {
  const out: File[] = [];
  // Pages 2-3 and 6-7 as spreads, 4 and 5 as single pages.
  out.push(await mk("Booklet 02-03.jpg", pageW * 2, pageH, (g, w, h) => {
    g.fillStyle = "#f1faee"; g.fillRect(0, 0, w, h);
    txt(g, "PAGE 2", w / 4, h / 2, 70, "#1d3557"); txt(g, "PAGE 3", (w * 3) / 4, h / 2, 70, "#e63946");
  }));
  for (const n of [4, 5]) out.push(await mk(`Booklet ${String(n).padStart(2, "0")}.jpg`, pageW, pageH, (g, w, h) => {
    g.fillStyle = n % 2 ? "#fdf0d5" : "#edf6f9"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) txt(g, "Lyrics line " + (i + 1), w / 2, 140 + i * 60, 34, "#333");
    txt(g, `PAGE ${n}`, w / 2, h - 60, 50, "#1d3557");
  }));
  out.push(await mk("Booklet 06-07.jpg", pageW * 2, pageH, (g, w, h) => {
    g.fillStyle = "#14213d"; g.fillRect(0, 0, w, h);
    txt(g, "PAGE 6", w / 4, h / 2, 70); txt(g, "PAGE 7", (w * 3) / 4, h / 2, 70, "#fca311");
  }));
  out.push(await mk("Booklet back.jpg", pageW, pageH, (g, w, h) => {
    g.fillStyle = "#1d3557"; g.fillRect(0, 0, w, h); txt(g, "BOOKLET BACK", w / 2, h / 2, 60);
  }));
  return out;
}

const label = (name: string, side: string, col: string) =>
  mk(name, 100, 100, (g, w, h) => {
    g.fillStyle = col;
    g.beginPath();
    g.arc(w / 2, h / 2, w / 2, 0, 7);
    g.fill();
    txt(g, "NIGHT CITY", w / 2, h * 0.28, 60);
    txt(g, `SIDE ${side}`, w / 2, h * 0.72, 54);
  }, 6);

export async function sampleFiles(kind: "cd" | "dvd" | "bluray" | "vinyl" | "cassette"): Promise<File[]> {
  if (kind === "vinyl") {
    const W = 314;
    const spine = 6;
    return [
      await mk("Outside.jpg", W * 2 + spine, W, (g, w, h) => {
        const k = w / (W * 2 + spine);
        g.fillStyle = "#14213d"; g.fillRect(0, 0, W * k, h);
        for (let i = 0; i < 10; i++) txt(g, `A${i + 1}. Track ${i + 1}`, (W * k) / 2, 260 + i * 90, 46);
        g.fillStyle = "#fca311"; g.fillRect(W * k, 0, spine * k, h);
        g.save(); g.translate((W + spine) * k, 0); art(g, W * k, h); g.restore();
      }, 4),
      await mk("Inside.jpg", W * 2, W, (g, w, h) => {
        g.fillStyle = "#2a9d8f"; g.fillRect(0, 0, w / 2, h);
        g.fillStyle = "#e9c46a"; g.fillRect(w / 2, 0, w / 2, h);
        txt(g, "GATEFOLD LEFT", w / 4, h / 2, 90); txt(g, "GATEFOLD RIGHT", (w * 3) / 4, h / 2, 90, "#000");
      }, 4),
      await mk("Inner Sleeve.jpg", W, W, (g, w, h) => {
        g.fillStyle = "#f1faee"; g.fillRect(0, 0, w, h); txt(g, "LYRICS · INNER SLEEVE", w / 2, h / 2, 70, "#333");
      }, 3),
      await label("Side A.jpg", "A", "#e63946"),
      await label("Side B.jpg", "B", "#3a86ff"),
      await label("Record 2 Side A.jpg", "C", "#8338ec"),
      await label("Record 2 Side B.jpg", "D", "#fb8500"),
      await mk("Obi.jpg", 70, 300, (g, w, h) => {
        g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); txt(g, "OBI", w / 2, h / 2, 60, "#d62828", Math.PI / 2);
      }, 3),
      await mk("Hype Sticker.png", 80, 50, (g, w, h) => {
        g.fillStyle = "#ffd60a"; g.fillRect(0, 0, w, h); txt(g, "180g VINYL", w / 2, h / 2, 70, "#000");
      }),
    ];
  }
  if (kind === "cassette") {
    const total = 63.5 + 12.7 + 15;
    return [
      await mk("J-Card.jpg", total, 101.6, (g, w, h) => {
        const k = w / total;
        g.fillStyle = "#14213d"; g.fillRect(0, 0, 15 * k, h);
        txt(g, "SIDE A / SIDE B", 7.5 * k, h / 2, 40, "#fff", Math.PI / 2);
        g.fillStyle = "#fca311"; g.fillRect(15 * k, 0, 12.7 * k, h);
        txt(g, "NIGHT CITY · CASSETTE", (15 + 6.35) * k, h / 2, 46, "#000", Math.PI / 2);
        g.save(); g.translate(27.7 * k, 0); art(g, 63.5 * k, h); g.restore();
      }),
      await mk("Tape Side A.jpg", 90, 50, (g, w, h) => {
        g.fillStyle = "#f1faee"; g.fillRect(0, 0, w, h); txt(g, "NIGHT CITY · A", w / 2, h * 0.2, 60, "#e63946");
      }),
      await mk("Tape Side B.jpg", 90, 50, (g, w, h) => {
        g.fillStyle = "#f1faee"; g.fillRect(0, 0, w, h); txt(g, "NIGHT CITY · B", w / 2, h * 0.2, 60, "#3a86ff");
      }),
    ];
  }
  const matrix = (name: string, code: string) =>
    mk(name, 120, 120, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w / 2);
      gr.addColorStop(0, "#f4f4f4"); gr.addColorStop(0.5, "#aab8c8"); gr.addColorStop(0.8, "#e6d2f0"); gr.addColorStop(1, "#8fa0b2");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      txt(g, code, w / 2, h * 0.6, 34, "#333");
    });
  const card = (name: string, label: string, col: string) =>
    mk(name, 100, 148, (g, w, h) => {
      g.fillStyle = col; g.fillRect(0, 0, w, h); txt(g, label, w / 2, h / 2, 70);
    });
  const extra = [
    await discFile("CD2.jpg", 2),
    await matrix("Disc 1 Matrix.jpg", "NC-001 A1"),
    await matrix("Disc 2 Matrix.jpg", "NC-002 B2"),
    await card("Insert 1 Front.jpg", "INSERT FRONT", "#6a4c93"),
    await card("Insert 1 Back.jpg", "INSERT BACK", "#1982c4"),
    await mk("IMG_4411.jpg", 160, 100, (g, w, h) => {
      g.fillStyle = "#555"; g.fillRect(0, 0, w, h); txt(g, "FOTO SUELTA", w / 2, h / 2, 70);
    }),
    await mk("Sticker.png", 40, 30, (g, w, h) => {
      g.fillStyle = "#ffd60a"; g.fillRect(0, 0, w, h); txt(g, "LIMITED", w / 2, h * 0.4, 60, "#000"); txt(g, "EDITION", w / 2, h * 0.72, 50, "#000");
    }),
  ];
  const disc = await mk("Disc.jpg", 120, 120, (g, w, h) => {
    g.fillStyle = "#e63946";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#1d3557";
    g.beginPath();
    g.arc(w / 2, h / 2, w * 0.35, 0, 7);
    g.fill();
    txt(g, "NIGHT CITY", w / 2, h * 0.2, 70);
    txt(g, "DISC", w / 2, h * 0.8, 60);
  });
  if (kind === "cd") {
    return [
      ...extra,
      ...(await bookletFiles(120, 120)),
      await mk("Slipcase.jpg", 284, 127, (g, w, h) => {
        g.fillStyle = "#222"; g.fillRect(0, 0, w, h); txt(g, "O-CARD BACK", w / 4, h / 2, 60); txt(g, "O-CARD FRONT", (w * 3) / 4, h / 2, 60, "#fca311");
      }),
      await mk("Front.jpg", 120, 120, art),
      await mk("Back.jpg", 151, 118, (g, w, h) => {
        g.fillStyle = "#14213d";
        g.fillRect(0, 0, w, h);
        const s = 6.5 * 8;
        g.fillStyle = "#fca311";
        g.fillRect(0, 0, s, h);
        g.fillRect(w - s, 0, s, h);
        txt(g, "NIGHT CITY · SPINE", s / 2, h / 2, 30, "#000", Math.PI / 2);
        txt(g, "NIGHT CITY · SPINE", w - s / 2, h / 2, 30, "#000", Math.PI / 2);
        for (let i = 0; i < 10; i++) txt(g, `${i + 1}. Track number ${i + 1}`, w / 2, 120 + i * 70, 40);
      }),
      disc,
      await mk("Obi.jpg", 70, 124, (g, w, h) => {
        const side = ((70 - 11) / 2) * 8;
        g.fillStyle = "#fff";
        g.fillRect(0, 0, w, h);
        g.fillStyle = "#d62828";
        g.fillRect(0, 0, w, h * 0.18);
        g.fillStyle = "#000";
        g.fillRect(side, 0, 11 * 8, h);
        txt(g, "OBI BACK", side / 2, h / 2, 26, "#000", Math.PI / 2);
        txt(g, "OBI SPINE", w / 2, h / 2, 34, "#fff", Math.PI / 2);
        txt(g, "OBI FRONT", w - side / 2, h / 2, 26, "#d62828", Math.PI / 2);
      }),
      await mk("Top Sticker.jpg", 102, 30, (g, w, h) => {
        g.fillStyle = "#fca311"; g.fillRect(0, 0, w, h);
        g.fillStyle = "#14213d"; g.fillRect(0, h * 0.34, w, h * 0.33);
        txt(g, "NIGHT CITY · NC-001", w / 2, h / 2, 40, "#fca311");
        txt(g, "FRONT FOLD", w / 2, h * 0.84, 30, "#000");
      }),
      await mk("Inlay inside.jpg", 151, 118, (g, w, h) => {
        g.fillStyle = "#2a9d8f";
        g.fillRect(0, 0, w, h);
        txt(g, "UNDER TRAY", w / 2, h / 2, 80);
      }),
    ];
  }
  const coverH = kind === "dvd" ? 183 : 150;
  const spine = kind === "dvd" ? 14 : 12;
  const side = (273 - spine) / 2;
  return [
    ...extra.map((f) => (f.name === "CD2.jpg" ? new File([f], "Disc 2.jpg", { type: f.type }) : f)),
    ...(await bookletFiles(120, kind === "dvd" ? 180 : 148)),
    await mk("Cover.jpg", 273, coverH, (g, _w, h) => {
      const k = 8;
      g.fillStyle = "#14213d";
      g.fillRect(0, 0, side * k, h);
      for (let i = 0; i < 8; i++) txt(g, `Scene ${i + 1} · feature`, (side * k) / 2, 200 + i * 80, 40);
      g.fillStyle = "#fca311";
      g.fillRect(side * k, 0, spine * k, h);
      txt(g, "NIGHT CITY · SPINE", (side + spine / 2) * k, h / 2, 50, "#000", Math.PI / 2);
      g.save();
      g.translate((side + spine) * k, 0);
      art(g, side * k, h);
      g.restore();
    }),
    await mk("Inside cover.jpg", 273, coverH, (g, w, h) => {
      g.fillStyle = "#2a9d8f";
      g.fillRect(0, 0, w / 2, h);
      g.fillStyle = "#e9c46a";
      g.fillRect(w / 2, 0, w / 2, h);
      txt(g, "INSIDE LEFT", w / 4, h / 2, 70);
      txt(g, "INSIDE RIGHT", (w * 3) / 4, h / 2, 70, "#000");
    }),
    disc,
  ];
}
