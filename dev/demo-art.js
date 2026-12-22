// Made-up albums for the README pictures. Runs in the page (dev/screenshots.mjs loads it), so no real scans are used.
const K = 9; // px per mm
const FONT = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

async function draw(name, w, h, fn, folder = "") {
  const c = document.createElement("canvas");
  c.width = Math.round(w * K);
  c.height = Math.round(h * K);
  const g = c.getContext("2d");
  g.scale(K, K);
  fn(g, w, h);
  const blob = await new Promise((r) => c.toBlob(r, "image/png"));
  const f = new File([blob], name, { type: "image/png" });
  if (folder) Object.defineProperty(f, "webkitRelativePath", { value: `${folder}/${name}` });
  return f;
}
const fill = (g, c, x, y, w, h) => ((g.fillStyle = c), g.fillRect(x, y, w, h));
const dot = (g, c, x, y, r) => ((g.fillStyle = c), g.beginPath(), g.arc(x, y, r, 0, 7), g.fill());
function text(g, s, x, y, size, color, { align = "left", weight = 600, rot = 0, gap = 0 } = {}) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.fillStyle = color;
  g.font = `${weight} ${size}px ${FONT}`;
  g.letterSpacing = `${gap}px`;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.fillText(s, 0, 0);
  g.restore();
}

// ---- "Low Tide Radio" by Marea Baja: a harbour at dusk, in four flat colours
const NIGHT = "#16283a", TEAL = "#2d6a6f", SAND = "#f4e3c1", CORAL = "#ee6c4d";
function harbour(g, w, h) {
  const sea = h * 0.62;
  fill(g, CORAL, 0, 0, w, h);
  fill(g, "#f2886b", 0, sea - h * 0.2, w, h * 0.2);
  dot(g, SAND, w * 0.64, sea - h * 0.13, h * 0.2);
  fill(g, TEAL, 0, sea, w, h - sea);
  for (let i = 0; i < 9; i++) {
    const len = h * (0.34 - i * 0.03);
    fill(g, i % 2 ? "#f2886b" : SAND, w * 0.64 - len / 2 + (i % 3) * 1.6, sea + 2.5 + i * h * 0.036, len, h * 0.011);
  }
  // Cranes and a radio mast
  g.strokeStyle = NIGHT;
  g.lineWidth = h * 0.014;
  const line = (...p) => (g.beginPath(), p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))), g.stroke());
  for (const [x, k] of [[w * 0.14, 1], [w * 0.33, 0.72]]) {
    const top = sea - h * 0.42 * k;
    line([x - 4 * k, sea], [x, top], [x + 4 * k, sea]);
    line([x - 9 * k, top + 6 * k], [x + 20 * k, top - 5 * k]);
    line([x + 18 * k, top - 4.4 * k], [x + 18 * k, top + 13 * k]);
  }
  line([w * 0.88, sea], [w * 0.88, sea - h * 0.5]);
  dot(g, SAND, w * 0.88, sea - h * 0.5, h * 0.014);
  fill(g, NIGHT, 0, sea - h * 0.035, w, h * 0.04);
}
function front(g, w, h) {
  harbour(g, w, h);
  text(g, "LOW TIDE", w - 7, 13, 9.4, NIGHT, { weight: 800, gap: 0.5, align: "right" });
  text(g, "RADIO", w - 7, 22.5, 9.4, NIGHT, { weight: 800, gap: 0.5, align: "right" });
  text(g, "MAREA BAJA", w - 6, h - 7, 4.6, SAND, { gap: 1.6, align: "right" });
}
const TRACKS = ["Harbour Lights", "Static at 5 AM", "Salt on the Dial", "Long Wave", "Ferry to Nowhere", "Copper Weather", "The Keeper's Tape", "Undertow", "Signal Lost", "Low Tide Radio"];
function disc(n, bg, ink) {
  return (g, w, h) => {
    fill(g, bg, 0, 0, w, h);
    for (let r = 58; r > 24; r -= 5) {
      g.strokeStyle = ink;
      g.globalAlpha = 0.16;
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(w / 2, h / 2, r, 0, 7);
      g.stroke();
    }
    g.globalAlpha = 1;
    text(g, "LOW TIDE RADIO", w / 2, 27, 6.6, ink, { align: "center", weight: 800, gap: 0.4 });
    text(g, "MAREA BAJA", w / 2, 92, 4.4, ink, { align: "center", gap: 1.4 });
    text(g, `DISC ${n}`, w / 2, 100, 3.6, ink, { align: "center", gap: 0.8 });
  };
}
const lyrics = (title, bg, ink) => (g, w, h) => {
  fill(g, bg, 0, 0, w, h);
  text(g, title, 12, 18, 7, ink, { weight: 800 });
  g.globalAlpha = 0.55;
  for (let i = 0; i < 17; i++) if (i % 5 !== 4) fill(g, ink, 12, 32 + i * 4.6, 34 + ((i * 37) % 46), 1.3);
  g.globalAlpha = 1;
};

const album = async () => [
  await draw("Front.png", 120, 120, front),
  await draw("Back.png", 151, 118, (g, w, h) => {
    fill(g, NIGHT, 0, 0, w, h);
    g.save();
    g.beginPath();
    g.rect(80, 0, w - 80, h);
    g.clip();
    g.translate(56, 0);
    harbour(g, 100, h);
    g.restore();
    TRACKS.forEach((t, i) => (text(g, String(i + 1).padStart(2, "0"), 14, 16 + i * 8.2, 4, CORAL, { weight: 800 }), text(g, t, 23, 16 + i * 8.2, 4.6, SAND)));
    text(g, "© Marea Baja · MB-007", 14, 108, 2.8, "#8fa5ac", { weight: 400 });
    for (const [x, rot] of [[0, -Math.PI / 2], [w - 6.5, Math.PI / 2]]) {
      fill(g, SAND, x, 0, 6.5, h);
      text(g, "MAREA BAJA   LOW TIDE RADIO", x + 3.25, h / 2, 4.2, NIGHT, { align: "center", weight: 800, rot, gap: 0.3 });
    }
  }),
  await draw("Back Tray.png", 151, 118, (g, w, h) => {
    fill(g, TEAL, 0, 0, w, h);
    g.strokeStyle = SAND;
    g.globalAlpha = 0.5;
    g.lineWidth = 0.8;
    for (let i = 0; i < 13; i++) {
      g.beginPath();
      for (let x = 0; x <= w; x += 2) g.lineTo(x, 6 + i * 9 + Math.sin(x / 9 + i) * 2.4);
      g.stroke();
    }
    g.globalAlpha = 1;
  }),
  await draw("Disc 1.png", 120, 120, disc(1, CORAL, SAND)),
  await draw("Disc 2.png", 120, 120, disc(2, NIGHT, SAND)),
  await draw("Obi.png", 70, 120, (g, w, h) => {
    const s = (w - 11) / 2;
    fill(g, SAND, 0, 0, w, h);
    fill(g, CORAL, 0, 0, w, 24);
    fill(g, NIGHT, s, 0, 11, h);
    text(g, "MAREA BAJA · LOW TIDE RADIO", w / 2, h / 2 + 6, 4.6, SAND, { align: "center", weight: 800, rot: Math.PI / 2 });
    text(g, "LOW TIDE RADIO", w - s / 2 - 3, 74, 7.4, NIGHT, { align: "center", weight: 800, rot: Math.PI / 2 });
    text(g, "MAREA BAJA", w - s / 2 + 6.5, 74, 4, CORAL, { align: "center", rot: Math.PI / 2, gap: 1 });
    text(g, "2CD", w - s / 2, 12, 8.5, SAND, { align: "center", weight: 800 });
    for (let i = 0; i < 10; i++) fill(g, NIGHT, 6, 34 + i * 7, 14 + ((i * 29) % 8), 1.1);
  }),
  await draw("Booklet 02-03.png", 240, 120, (g, w, h) => {
    lyrics("Harbour Lights", SAND, NIGHT)(g, 120, h);
    g.save();
    g.translate(120, 0);
    harbour(g, 120, h);
    g.restore();
  }),
  await draw("Booklet 04.png", 120, 120, lyrics("Static at 5 AM", TEAL, SAND)),
  await draw("Booklet 05.png", 120, 120, lyrics("Salt on the Dial", CORAL, NIGHT)),
  await draw("Booklet Back.png", 120, 120, (g, w, h) => (fill(g, NIGHT, 0, 0, w, h), dot(g, CORAL, w / 2, h / 2, 22))),
  await draw("Insert 1 Front.png", 100, 148, (g, w, h) => {
    harbour(g, w, h);
    text(g, "WISH YOU WERE ON AIR", w / 2, 16, 6, SAND, { align: "center", weight: 800 });
  }),
];

// ---- A shelf of other albums: one drawing per cover, all flat shapes
const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const PATTERNS = [
  (g, w, h, [a, b, c]) => { fill(g, a, 0, 0, w, h); for (let r = 7; r > 0; r--) dot(g, r % 2 ? b : c, w / 2, h * 0.44, r * w * 0.052); },
  (g, w, h, [a, b, c]) => { for (let i = 0; i < 12; i++) fill(g, [a, b, c][i % 3], 0, (i * h) / 12, w, h / 12 + 0.2); },
  (g, w, h, [a, b, c], r) => { fill(g, a, 0, 0, w, h); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if (r() > 0.4) fill(g, r() > 0.5 ? b : c, 12 + i * (w - 24) / 6, 10 + j * h * 0.115, (w - 24) / 7, h * 0.095); },
  (g, w, h, [a, b, c]) => { fill(g, a, 0, 0, w, h); for (const [x, y, k] of [[0.1, 0.72, b], [0.42, 0.72, c]]) { g.fillStyle = k; g.beginPath(); g.moveTo(w * x, h * y); g.lineTo(w * (x + 0.25), h * 0.2); g.lineTo(w * (x + 0.5), h * y); g.fill(); } },
  (g, w, h, [a, b, c]) => { fill(g, a, 0, 0, w, h); dot(g, b, w * 0.4, h * 0.4, w * 0.27); g.globalCompositeOperation = "multiply"; dot(g, c, w * 0.62, h * 0.48, w * 0.27); g.globalCompositeOperation = "source-over"; },
  (g, w, h, [a, b, c], r) => { fill(g, a, 0, 0, w, h); for (let i = 0; i < 24; i++) { const t = h * (0.12 + r() * 0.4); fill(g, i % 4 ? b : c, 8 + (i * (w - 16)) / 24, h * 0.42 - t / 2, (w - 16) / 34, t); } },
];
const SHELF = [
  ["Ana Prisma", "Paper Planets", ["#23395b", "#f7c59f", "#ef6f6c"]], ["Bosque Doble", "Second Forest", ["#1f4d3a", "#a7c957", "#f2e8cf"]],
  ["Cinder Lane", "Quiet Machines", ["#ece2d0", "#2b2d42", "#d90429"]], ["Dune Relay", "Mirage Service", ["#e9c46a", "#e76f51", "#264653"]],
  ["Elio Vantes", "Overlap", ["#fefae0", "#f4a261", "#2a9d8f"]], ["Fata Mora", "Pulse Index", ["#161a1d", "#ff4d6d", "#ffe5d9"]],
  ["Glasshouse Club", "Rooms", ["#5f0f40", "#fb8b24", "#ffd6a5"]], ["Hotel Meridian", "Late Checkout", ["#0d3b66", "#faf0ca", "#f95738"]],
  ["Isla Norte", "Cartography", ["#d8e2dc", "#3d5a80", "#ee6c4d"]], ["Juniper Coast", "North Face", ["#cad2c5", "#354f52", "#84a98c"]],
  ["Kilo Verne", "Soft Collision", ["#f8edeb", "#ffb4a2", "#6d6875"]], ["Luz Cobre", "Voltage", ["#ffbe0b", "#3a0ca3", "#f72585"]],
  ["Mira Solent", "Glass Weather", ["#0b525b", "#fee440", "#f15bb5"]], ["Nubes Bajas", "Domingo", ["#e63946", "#f1faee", "#457b9d"]],
  ["Oslo Transit", "Night Bus", ["#22223b", "#c9ada7", "#f2e9e4"]], ["Pale Orchard", "Windfall", ["#606c38", "#fefae0", "#dda15e"]],
  ["Quarry Hymns", "Stone Choir", ["#3d405b", "#f2cc8f", "#e07a5f"]], ["Rita Volcán", "Magma", ["#9d0208", "#ffba08", "#03071e"]],
  ["Sable Drive", "Afterimage", ["#e0e1dd", "#1b263b", "#778da9"]], ["Tomás Lira", "Seven Strings", ["#582f0e", "#e6b566", "#c2c5aa"]],
  ["Umbra Park", "Shade Garden", ["#10451d", "#b7efc5", "#ffd166"]], ["Vera Kōen", "Lanterns", ["#fcd5ce", "#d62828", "#003049"]],
  ["Westfold", "Long Grass", ["#dad7cd", "#588157", "#bc6c25"]], ["Yuma Static", "Desert FM", ["#f28482", "#f7ede2", "#335c67"]],
];
async function shelf() {
  const out = [];
  for (const [n, [artist, title, colors]] of SHELF.entries()) {
    const dir = `Collection/${artist} - ${title}`;
    const cover = (g, w, h) => {
      PATTERNS[n % PATTERNS.length](g, w, h, colors, rnd(n * 97 + 11));
      fill(g, colors[0], 0, h * 0.8, w, h * 0.2);
      const ink = /^#(e|f|d|c)/.test(colors[0]) ? "#1d1d22" : "#fff6e6";
      text(g, title, w * 0.07, h * 0.875, w * 0.078, ink, { weight: 800 });
      text(g, artist, w * 0.07, h * 0.95, w * 0.046, ink, { weight: 400 });
    };
    out.push(await draw("Front.png", 120, 120, cover, dir));
    if (n % 4 === 1)
      out.push(await draw("Obi.png", 70, 120, (g, w, h) => {
        fill(g, "#fbf6ea", 0, 0, w, h);
        fill(g, colors[2], 0, h * 0.8, w, h * 0.2);
        text(g, title.toUpperCase(), w - 15, h * 0.4, 7, "#1d1d22", { align: "center", weight: 800, rot: Math.PI / 2 });
        text(g, title, w / 2, h * 0.4, 5, "#1d1d22", { align: "center", weight: 800, rot: Math.PI / 2 });
      }, dir));
  }
  return out;
}
window.demo = { album, shelf };
