// Takes the README pictures: opens the dev server (npm run dev) in a hidden Edge or Chrome, loads the made-up
// albums of dev/demo-art.js and saves them in docs/screenshots.   Run: node dev/screenshots.mjs [name…]
// With --album=<folder> --out=<folder> [--name=<title>] [--spread=<n>] it takes them of that album instead, and leaves docs/screenshots alone.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
const album = option("album");
if (album && !option("out")) throw new Error("--album needs --out=<folder>");
const title = album && (option("name") ?? basename(album));
const OUT = album ? option("out") : join(ROOT, "docs/screenshots");
const only = args.filter((a) => !a.startsWith("--"));
const browser = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((p) => p && existsSync(p));
if (!browser) throw new Error("No Edge or Chrome found: set BROWSER_PATH");

const profile = mkdtempSync(join(tmpdir(), "inlay-shots-"));
const PORT = 9377;
const proc = spawn(browser, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const tabs = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      const ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
      await new Promise((ok, no) => ((ws.onopen = ok), (ws.onerror = no)));
      return ws;
    } catch {
      await sleep(200);
    }
  }
  throw new Error("The browser did not start");
}

let ws;
try {
  ws = await connect();
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    waiting.get(m.id)?.(m);
    waiting.delete(m.id);
  };
  const send = (method, params = {}) =>
    new Promise((ok, no) => {
      waiting.set(++id, (m) => (m.error ? no(new Error(m.error.message)) : ok(m.result)));
      ws.send(JSON.stringify({ id, method, params }));
    });
  const run = async (expression) => {
    const r = await send("Runtime.evaluate", { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const open = async (lang) => {
    await send("Page.navigate", { url: "http://localhost:1440/" });
    await sleep(1500);
    await run(`localStorage.clear(); localStorage.setItem("inlay:lang", "${lang}"); localStorage.setItem("inlay:libraryView", "3d");`);
    await send("Page.navigate", { url: "http://localhost:1440/" });
    for (let i = 0; i < 40 && !(await run("return !!window.__inlay")); i++) await sleep(250);
    await run(readFileSync(join(ROOT, "dev/demo-art.js"), "utf8"));
    if (album) {
      await run(`const i = document.createElement("input"); i.type = "file"; i.multiple = true; i.id = "album"; i.hidden = true; document.body.append(i);`);
      const { root } = await send("DOM.getDocument");
      const { nodeId } = await send("DOM.querySelector", { nodeId: root.nodeId, selector: "#album" });
      const files = readdirSync(album).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).map((f) => join(album, f));
      await send("DOM.setFileInputFiles", { nodeId, files });
      await run(`await __inlay.ingest([...document.querySelector("#album").files], true, ${JSON.stringify(title)});`);
      await sleep(5000);
    } else await run(`await __inlay.ingest(await demo.album(), true, "Marea Baja - Low Tide Radio"); __inlay.setFormat("cd-jewel", 2);`);
    await sleep(1500);
  };
  const shot = async (name) => {
    const { data } = await send("Page.captureScreenshot", { format: "webp", quality: 88 });
    writeFileSync(join(OUT, `${name}.webp`), Buffer.from(data, "base64"));
    console.log(join(OUT, `${name}.webp`));
  };
  const SHOTS = {
    open: `__inlay.view("open");`,
    case: `__inlay.view("angle"); __inlay.viewer.setOpen(0);`,
    booklet: `__inlay.setMode("booklet"); __inlay.viewer.turnPage(0, ${Number(option("spread") ?? 1)});`,
    discs: `__inlay.setMode("discs");`,
    layout: `__inlay.setMode("layout");`,
    guide: `__inlay.setMode("case"); dispatchEvent(new KeyboardEvent("keydown", { key: "g" }));`,
    library: `[...document.querySelectorAll("button")].find((b) => /Library|Biblioteca/.test(b.textContent)).click();
      await new Promise((r) => setTimeout(r, 300));
      const input = [...document.querySelectorAll("input[webkitdirectory]")].at(-1);
      const files = await demo.shelf();
      const name = ${JSON.stringify(album ? title : "")};
      for (const f of document.querySelector("#album")?.files ?? []) files.push(Object.defineProperty(f, "webkitRelativePath", { value: "Collection/" + name + "/" + f.name }));
      Object.defineProperty(input, "files", { value: files });
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise((r) => setTimeout(r, 2500));
      const c = document.querySelector(".s3d canvas"), b = c.getBoundingClientRect();
      c.setPointerCapture = () => {};
      // Tries along the shelf until the wanted case comes out (any, for the made-up ones).
      for (let x = 0.5; x < 0.95; x += 0.01) {
        const at = { clientX: b.x + b.width * x, clientY: b.y + b.height * 0.55, bubbles: true, pointerId: 1, button: 0 };
        for (const e of ["pointermove", "pointerdown", "pointerup"]) c.dispatchEvent(new PointerEvent(e, at));
        await new Promise((r) => setTimeout(r, 60));
        if (!name || document.querySelector(".s3d").innerText.includes(name)) break;
      }
      await new Promise((r) => setTimeout(r, 1500));`,
  };
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1.5, mobile: false });
  mkdirSync(OUT, { recursive: true });
  await open("en");
  for (const [name, code] of Object.entries(SHOTS)) {
    if (only.length && !only.includes(name)) continue;
    await run(`__inlay.setMode("case"); document.querySelector(".veil .close")?.click();`);
    await run(code);
    await sleep(1600);
    await shot(name);
  }
} finally {
  ws?.close();
  proc.kill();
  await sleep(800);
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  } catch {
    // The browser may still be closing: the system clears its temp folder.
  }
}
