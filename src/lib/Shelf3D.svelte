<script lang="ts">
  // The collection as a real shelf: cases stand spine-out; hover pulls one forward,
  // click turns it to show the cover, double click (or the button) opens the album.
  import { onMount } from "svelte";
  import * as THREE from "three";
  import type { ShelfAlbum } from "./Library.svelte";
  import { clearEdges, clearPlastic, obiStrip } from "./parts";
  import type { PlasticColor } from "./cases";
  import { count, t as tr } from "./i18n.svelte";

  /** Full-quality pictures for a case on the shelf. */
  export interface ShelfArt {
    cover?: HTMLCanvasElement;
    /** The spine strip cut from the back card scan. */
    spine?: HTMLCanvasElement;
    obi?: HTMLCanvasElement;
    obiBack?: HTMLCanvasElement;
    obiFlip?: boolean;
    obiFold?: [number, number] | null;
    /** The back card scan, seen through the clear tray. */
    back?: HTMLCanvasElement;
    trayColor?: PlasticColor;
  }

  let {
    albums,
    covers,
    want,
    art,
    onopen,
  }: {
    albums: ShelfAlbum[];
    covers: Record<string, string>;
    want: (a: ShelfAlbum) => void;
    art: (a: ShelfAlbum) => Promise<ShelfArt | null>;
    onopen: (a: ShelfAlbum) => void;
  } = $props();

  let host: HTMLDivElement;
  let picked = $state<ShelfAlbum | null>(null);
  let hover = $state<ShelfAlbum | null>(null);

  // Jewel-case size in mm: the shelf shows the 10 mm spine.
  const T = 10.4, H = 125, D = 142, GAP = 1.2, PER_ROW = 48, ROW_H = 175;
  /** Tray edges seen through the shell, by tray colour: silver discs behind clear plastic by default. */
  const TRAY_EDGE: Record<string, number> = { clear: 0xc4c8cd, blue: 0x5a86c8, smoke: 0x4a4a50, black: 0x15171a, white: 0xe8e8e4 };
  const SHELL = clearPlastic(0xeef6fa, 0.14);

  interface Slot {
    album: ShelfAlbum;
    group: THREE.Group;
    box: THREE.Mesh;
    home: THREE.Vector3;
    out: number;
    turn: number;
    coverSet: boolean;
    /** 0 not asked, 1 loading, 2 done. */
    art: number;
  }

  function spineTexture(name: string, colour: string) {
    const c = document.createElement("canvas");
    c.width = 1000;
    c.height = 84;
    const g = c.getContext("2d")!;
    g.fillStyle = colour;
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "rgba(255,255,255,.07)";
    g.fillRect(0, 0, c.width, 4);
    let size = 40;
    g.font = `700 ${size}px Tahoma, Verdana, sans-serif`;
    const text = name.toUpperCase();
    while (g.measureText(text).width > c.width - 60 && size > 12) {
      size -= 2;
      g.font = `700 ${size}px Tahoma, Verdana, sans-serif`;
    }
    const light = /^#?[89a-f]/i.test(colour.replace(/^hsl.*?(\d+)%\)$/, ""));
    g.fillStyle = light ? "#141414" : "#f3eee2";
    g.textBaseline = "middle";
    g.fillText(text, 30, c.height / 2 + 2);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  /** A colour per album from its name, until its cover is known. */
  function nameColour(name: string) {
    let h = 0;
    for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return `hsl(${h % 360} 38% ${22 + (h % 18)}%)`;
  }

  let slots: Slot[] = [];
  /** Bumped on every rebuild so the cover effect sees the new boxes. */
  let built = $state(0);
  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera;
  let renderer: THREE.WebGLRenderer;
  let shelfGroup: THREE.Group;
  let camX = 0, camXTarget = 0, camY = 0, camYTarget = 0, rows = 1, rowLen = 0;
  const loader = new THREE.TextureLoader();

  function build(list: ShelfAlbum[]) {
    if (!scene) return;
    if (shelfGroup) {
      scene.remove(shelfGroup);
      shelfGroup.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
          o.geometry.dispose();
          for (const m of [o.material].flat().filter((m) => m !== SHELL)) {
            (m as THREE.MeshStandardMaterial).map?.dispose();
            m.dispose();
          }
        }
      });
    }
    shelfGroup = new THREE.Group();
    slots = [];
    rows = Math.max(1, Math.ceil(list.length / PER_ROW));
    // Cases of 3 or more discs are fat boxes: about 24 mm thick.
    const thick = list.map((a) => {
      let n = 0;
      for (const f of a.files) {
        const m = f.toLowerCase().match(/\b(?:disc|disk|cd)\s?0?(\d)\b/);
        if (m) n = Math.max(n, +m[1]);
      }
      return n >= 3 ? 24 : T;
    });
    const xs: number[] = [];
    let rowW = 0;
    rowLen = 0;
    list.forEach((_, i) => {
      if (i % PER_ROW === 0) rowW = 0;
      xs.push(rowW + thick[i] / 2);
      rowW += thick[i] + GAP;
      rowLen = Math.max(rowLen, rowW);
    });
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.7 });
    for (let r = 0; r < rows; r++) {
      const y = -r * ROW_H;
      const board = new THREE.Mesh(new THREE.BoxGeometry(rowLen + 40, 14, D + 30), wood);
      board.position.set(rowLen / 2, y - H / 2 - 7, -6);
      board.receiveShadow = true;
      shelfGroup.add(board);
      const back = new THREE.Mesh(new THREE.BoxGeometry(rowLen + 40, ROW_H, 4), wood);
      back.position.set(rowLen / 2, y + (ROW_H - H) / 2 - 14, -D / 2 - 22);
      shelfGroup.add(back);
    }
    list.forEach((a, i) => {
      const r = Math.floor(i / PER_ROW);
      const group = new THREE.Group();
      const t = thick[i];
      const home = new THREE.Vector3(xs[i], -r * ROW_H, 0);
      group.position.copy(home);
      // What is inside the clear shell: the cards, and the tray's edges with the discs.
      const tray = new THREE.MeshPhysicalMaterial({ color: TRAY_EDGE.clear, roughness: 0.3, clearcoat: 0.6 });
      const backCard = new THREE.MeshStandardMaterial({ color: 0x9fa3a8, roughness: 0.5 });
      const spine = new THREE.MeshPhysicalMaterial({ map: spineTexture(a.name, nameColour(a.name)), roughness: 0.4, clearcoat: 0.8 });
      const cover = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5 });
      // Box faces: +x, -x, +y, -y, +z (spine, facing the room), -z.
      const box = new THREE.Mesh(new THREE.BoxGeometry(t - 0.9, H - 0.9, D - 0.9), [cover, backCard, tray, tray, spine, tray]);
      box.userData.t = t;
      box.castShadow = true;
      box.userData.index = i;
      // The clear plastic shell around it, with light edges as in a photo.
      const shell = new THREE.Mesh(new THREE.BoxGeometry(t, H, D), SHELL);
      shell.raycast = () => {};
      shell.renderOrder = 2;
      group.add(box, shell, clearEdges(t, H, D));
      shelfGroup.add(group);
      slots.push({ album: a, group, box, home, out: 0, turn: 0, coverSet: false, art: 0 });
    });
    scene.add(shelfGroup);
    built++;
    // Text along the spine reads bottom to top, like most CDs.
    for (const s of slots) {
      const m = (s.box.material as THREE.Material[])[4] as THREE.MeshPhysicalMaterial;
      m.map!.center.set(0.5, 0.5);
      m.map!.rotation = Math.PI / 2;
    }
    // Start where the whole row fits, or at its beginning for long shelves.
    camXTarget = camX = rowLen < 360 ? rowLen / 2 : 160;
    camYTarget = 0;
    want0();
  }

  /** Ask for covers of the albums near the camera, and the full-quality art of the nearest. */
  function want0() {
    for (const s of slots) if (Math.abs(s.home.x - camXTarget) < 420 && Math.abs(s.home.y - camYTarget) < 400) want(s.album);
    const near = slots
      .filter((s) => !s.art && Math.abs(s.home.y - camYTarget) < 200 && Math.abs(s.home.x - camXTarget) < 320)
      .sort((a, b) => Math.abs(a.home.x - camXTarget) - Math.abs(b.home.x - camXTarget));
    artQueue.push(...near.filter((s) => !artQueue.includes(s)));
    pumpArt();
  }

  const artQueue: Slot[] = [];
  let artBusy = 0;
  function pumpArt() {
    while (artBusy < 2 && artQueue.length) {
      const s = artQueue.shift()!;
      if (s.art || !slots.includes(s)) continue;
      s.art = 1;
      artBusy++;
      art(s.album)
        .then((a) => a && slots.includes(s) && applyArt(s, a))
        .catch(() => {})
        .finally(() => {
          s.art = 2;
          artBusy--;
          pumpArt();
        });
    }
  }

  function canvasTexture(c: HTMLCanvasElement) {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  }

  /** The back card without its two spines (151 mm wide with them, 138 without). */
  function backCrop(c: HTMLCanvasElement): HTMLCanvasElement {
    if (c.width / c.height < 1.22) return c;
    const sw = (c.width * 138) / 151;
    const out = document.createElement("canvas");
    out.width = Math.round(sw);
    out.height = c.height;
    out.getContext("2d")!.drawImage(c, (c.width - sw) / 2, 0, sw, c.height, 0, 0, out.width, out.height);
    return out;
  }

  /** The front of the case from a cover scan: a booklet spread shows its right half; a card with spines its middle. */
  function coverCrop(c: HTMLCanvasElement): HTMLCanvasElement {
    const a = c.width / c.height;
    let sx = 0, sw = c.width;
    if (a > 1.6) {
      sw = c.width / 2;
      sx = c.width - sw;
    } else if (a > 1.22) {
      sw = c.height * 1.17;
      sx = (c.width - sw) / 2;
    } else return c;
    const out = document.createElement("canvas");
    out.width = Math.round(sw);
    out.height = c.height;
    out.getContext("2d")!.drawImage(c, sx, 0, sw, c.height, 0, 0, out.width, out.height);
    return out;
  }

  function applyArt(s: Slot, a: ShelfArt) {
    const mats = s.box.material as THREE.Material[];
    // A tray picked as black or white shows as such; clear ones let the back card through.
    const tc = a.trayColor ?? "clear";
    for (const k of [2, 3, 5]) (mats[k] as THREE.MeshPhysicalMaterial).color.set(TRAY_EDGE[tc] ?? TRAY_EDGE.clear);
    const bm = mats[1] as THREE.MeshStandardMaterial;
    if (tc === "black" || tc === "white" || !a.back) bm.color.set(tc === "black" ? TRAY_EDGE.black : tc === "white" ? TRAY_EDGE.white : 0x9fa3a8);
    else {
      bm.map?.dispose();
      bm.map = canvasTexture(backCrop(a.back));
      bm.color.set(tc === "blue" ? 0xb5cdf0 : tc === "smoke" ? 0x8a8a90 : 0xffffff);
      bm.needsUpdate = true;
    }
    if (a.cover) {
      const m = mats[0] as THREE.MeshStandardMaterial;
      m.map?.dispose();
      m.map = canvasTexture(coverCrop(a.cover));
      m.color.set(0xffffff);
      m.needsUpdate = true;
      s.coverSet = true;
    }
    if (a.spine) {
      const m = mats[4] as THREE.MeshPhysicalMaterial;
      m.map?.dispose();
      m.map = canvasTexture(a.spine);
      m.needsUpdate = true;
    }
    if (a.obi) {
      // Built like the case's own obi (front +Z, spine -X), then turned so its spine faces the room.
      const off = 0.25;
      const t = s.box.userData.t ?? T;
      const obi = obiStrip(a.obi, H - 1, -D / 2 - off, t / 2 + off, -t / 2 - off, 0, a.obiFlip ?? false, a.obiBack, a.obiFold);
      obi.rotation.y = Math.PI / 2;
      s.group.add(obi);
    }
  }

  // Covers arrive as data URLs from the library: they go on the +x face (seen when the case turns).
  $effect(() => {
    built;
    for (const s of slots) {
      const url = covers[s.album.key];
      if (!url || s.coverSet) continue;
      s.coverSet = true;
      loader.load(url, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        const mats = s.box.material as THREE.Material[];
        (mats[0] as THREE.MeshStandardMaterial).map = tex;
        (mats[0] as THREE.MeshStandardMaterial).color.set(0xffffff);
        mats[0].needsUpdate = true;
        // Spine colour from the cover.
        const c = document.createElement("canvas");
        c.width = c.height = 6;
        const g = c.getContext("2d")!;
        g.drawImage(tex.image, 0, 0, 6, 6);
        const d = g.getImageData(0, 0, 6, 6).data;
        let rr = 0, gg = 0, bb = 0;
        for (let i = 0; i < d.length; i += 4) {
          rr += d[i];
          gg += d[i + 1];
          bb += d[i + 2];
        }
        const n = d.length / 4;
        const hex = "#" + [rr, gg, bb].map((v) => Math.round((v / n) * 0.75).toString(16).padStart(2, "0")).join("");
        const sm = mats[4] as THREE.MeshPhysicalMaterial;
        sm.map?.dispose();
        sm.map = spineTexture(s.album.name, hex);
        sm.map.center.set(0.5, 0.5);
        sm.map.rotation = Math.PI / 2;
        sm.needsUpdate = true;
      });
    }
  });

  $effect(() => {
    const list = albums;
    build(list);
    picked = null;
  });

  onMount(() => {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1512);
    scene.fog = new THREE.Fog(0x1a1512, 600, 1400);
    camera = new THREE.PerspectiveCamera(32, 1, 5, 5000);
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.shadowMap.enabled = true;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    host.appendChild(renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xfff4e0, 0x2a2018, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(120, 260, 380);
    scene.add(sun);
    build(albums);

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = host;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hit = (e: PointerEvent | MouseEvent): Slot | null => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const h = ray.intersectObjects(slots.map((s) => s.box))[0];
      return h ? slots[h.object.userData.index] : null;
    };
    let drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null;
    const el = renderer.domElement;
    el.addEventListener("pointerdown", (e) => {
      drag = { x: e.clientX, y: e.clientY, cx: camXTarget, cy: camYTarget, moved: false };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener("pointermove", (e) => {
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
        if (drag.moved) {
          camXTarget = THREE.MathUtils.clamp(drag.cx - dx * 0.9, 0, rowLen);
          camYTarget = THREE.MathUtils.clamp(drag.cy + dy * 0.9, -(rows - 1) * ROW_H, 0);
          want0();
        }
        return;
      }
      hover = hit(e)?.album ?? null;
      el.style.cursor = hover ? "pointer" : "grab";
    });
    el.addEventListener("pointerup", (e) => {
      const d = drag;
      drag = null;
      if (d?.moved) return;
      const s = hit(e);
      picked = s && s.album !== picked ? s.album : null;
      if (s) {
        camXTarget = s.home.x;
        camYTarget = s.home.y;
        want(s.album);
        if (!s.art) {
          artQueue.unshift(s);
          pumpArt();
        }
      }
    });
    el.addEventListener("dblclick", (e) => {
      const s = hit(e);
      if (s) onopen(s.album);
    });
    el.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        camXTarget = THREE.MathUtils.clamp(camXTarget + (e.deltaY + e.deltaX) * 0.6, 0, rowLen);
        want0();
      },
      { passive: false },
    );

    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      camX += (camXTarget - camX) * 0.12;
      camY += (camYTarget - camY) * 0.12;
      camera.position.set(camX + 60, camY + 40, 420);
      camera.lookAt(camX, camY, 0);
      for (const s of slots) {
        const isPicked = s.album === picked;
        const outT = isPicked ? 1 : s.album === hover ? 0.18 : 0;
        s.out += (outT - s.out) * 0.14;
        const turnT = isPicked ? 1 : 0;
        s.turn += (turnT - s.turn) * 0.12;
        // Slide out towards the room, then lift and turn the cover to face the camera.
        s.group.position.set(s.home.x, s.home.y + s.turn * 14, s.home.z + s.out * (D * 0.55 + 6));
        s.group.rotation.y = -s.turn * (Math.PI / 2);
      }
      renderer.render(scene, camera);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  });
</script>

<div class="shelf3d">
  <div class="gl" bind:this={host}></div>
  <div class="hud">
    {#if picked}
      <b>{picked.name}</b>
      <span>{count(picked.files.length, "image")}</span>
      <button class="primary" onclick={() => picked && onopen(picked)}>{tr("shelf.open")}</button>
    {:else}
      <span>{hover ? hover.name : tr("shelf.help")}</span>
    {/if}
  </div>
</div>

<style>
  .shelf3d {
    position: relative;
    height: 100%;
    min-height: 0;
  }
  .gl {
    position: absolute;
    inset: 0;
  }
  .gl :global(canvas) {
    display: block;
    width: 100%;
    height: 100%;
    cursor: grab;
  }
  .hud {
    position: absolute;
    left: 10px;
    right: 10px;
    bottom: 10px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 10px;
    background: rgba(7, 23, 19, 0.82);
    color: #63ffd8;
    font: 11px "Lucida Console", monospace;
  }
  .hud b {
    color: #fff3dc;
    font-size: 12px;
  }
  .hud button {
    margin-left: auto;
  }
</style>
