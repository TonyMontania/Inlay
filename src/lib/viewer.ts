// three.js scene: renderer, lights, orbit controls, camera presets and screenshots.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { buildCase, setMaxAnisotropy, type Built, type BuildInput, type Face } from "./models";
import { BookletModel } from "./booklet";
import type { Scene } from "./scenes";
import { t as tr } from "./i18n.svelte";

export type ViewName = "front" | "back" | "spine" | "angle" | "open";
export type ViewMode = "case" | "booklet" | "extras" | "discs" | "layout";
export type LightName = "studio" | "window" | "showcase" | "night";
export type BackdropName = "screen" | "wood" | "fabric" | "light" | "dark";

/** A tiling texture drawn on a canvas (no image files needed). */
function backdropTexture(kind: BackdropName): THREE.Texture | null {
  if (kind !== "wood" && kind !== "fabric") return null;
  const n = 1024;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d")!;
  if (kind === "wood") {
    // Planks with grain lines and small colour shifts.
    const planks = 4;
    for (let p = 0; p < planks; p++) {
      const y0 = (p * n) / planks;
      const hue = 24 + Math.random() * 6;
      g.fillStyle = `hsl(${hue} 42% ${30 + Math.random() * 6}%)`;
      g.fillRect(0, y0, n, n / planks);
      for (let i = 0; i < 70; i++) {
        const y = y0 + Math.random() * (n / planks);
        g.strokeStyle = `hsla(${hue} 50% ${Math.random() < 0.5 ? 18 : 42}% / ${0.08 + Math.random() * 0.18})`;
        g.lineWidth = 0.6 + Math.random() * 2.2;
        g.beginPath();
        g.moveTo(0, y);
        for (let x = 0; x <= n; x += 64) g.lineTo(x, y + Math.sin(x / 140 + i) * 3 + (Math.random() - 0.5) * 2);
        g.stroke();
      }
      g.fillStyle = "rgba(0,0,0,.45)";
      g.fillRect(0, y0, n, 2);
    }
  } else {
    // Woven fabric: fine crossing threads over a deep colour.
    g.fillStyle = "#2c3546";
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < n; i += 3) {
      g.fillStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.035})`;
      g.fillRect(i, 0, 1, n);
      g.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.06})`;
      g.fillRect(0, i, n, 1);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(kind === "wood" ? 4 : 10, kind === "wood" ? 4 : 10);
  t.anisotropy = 8;
  return t;
}

export class Viewer {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 5, 6000);
  private controls: OrbitControls;
  private ground: THREE.Mesh;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private shadowMat = new THREE.ShadowMaterial({ opacity: 0.28 });
  private floorMat: THREE.MeshStandardMaterial | null = null;
  private model: Built | null = null;
  private formatId: string | null = null;
  private booklet: BookletModel | null = null;
  private card: BookletModel | null = null;
  private mode: ViewMode = "case";
  /** The "discs" and "layout" views, built when first shown. */
  private scenes = new Map<ViewMode, Scene>();
  private lastTime = performance.now();
  private down = { x: 0, y: 0 };
  private open = 0;
  private openTarget = 0;
  private tween: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; start: number } | null = null;
  private resizeObs: ResizeObserver;
  private raf = 0;
  /** While recording a video, drives camera and opening every frame. */
  private director: ((now: number) => void) | null = null;
  onOpenChange?: (t: number) => void;
  /** When set, this viewer copies the other one's camera and opening (side-by-side compare). */
  private leader: Viewer | null = null;

  follow(leader: Viewer | null) {
    if (this.leader) this.leader.followers--;
    if (leader) leader.followers++;
    this.leader = leader;
    this.controls.enabled = !leader;
  }
  /** Called after a rebuild with how far the case can open (1 + flip trays / panels). */
  onModel?: (maxOpen: number) => void;
  onSpread?: (spread: number, total: number) => void;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(this.renderer.domElement);
    setMaxAnisotropy(this.renderer.capabilities.getMaxAnisotropy());

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environmentIntensity = 0.85;

    this.sun = new THREE.DirectionalLight(0xffffff, 1.6);
    this.sun.position.set(180, 320, 260);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -260;
    sc.right = sc.top = 260;
    sc.near = 10;
    sc.far = 1200;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.radius = 6;
    this.scene.add(this.sun);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444450, 0.35);
    this.scene.add(this.hemi);

    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), this.shadowMat);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 80;
    this.controls.maxDistance = 4200;
    this.controls.autoRotateSpeed = 1.2;
    this.controls.addEventListener("start", () => (this.tween = null));

    // A click (not a drag) on the booklet turns the page toward that side.
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", (e) => (this.down = { x: e.clientX, y: e.clientY }));
    el.addEventListener("pointerup", (e) => {
      const book = this.book;
      if (!book) return;
      if (Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 4) return;
      const r = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, this.camera);
      const hit = ray.intersectObject(book.root, true)[0];
      if (!hit) return;
      // A single card just flips over; a booklet turns toward the clicked side.
      if (book.spreads === 1) this.turnPage(0, book.spread ? 0 : 1);
      else this.turnPage(hit.point.x >= book.root.position.x ? 1 : -1);
    });

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(host);
    this.resize();
    this.loop();
  }

  setCase(inp: BuildInput) {
    this.lastRender = 0;
    const formatChanged = inp.format.id !== this.formatId;
    if (this.model) {
      this.scene.remove(this.model.root);
      this.model.dispose();
    }
    this.model = buildCase(inp);
    this.open = Math.min(this.open, this.model.maxOpen);
    this.openTarget = Math.min(this.openTarget, this.model.maxOpen);
    this.model.setOpen(this.open);
    this.model.root.visible = this.mode === "case";
    this.scene.add(this.model.root);
    this.formatId = inp.format.id;
    this.placeGround();
    this.onModel?.(this.model.maxOpen);
    if (formatChanged && this.mode === "case") this.view("angle", false);
  }

  /** The page model shown in the current mode, if any. */
  private get book(): BookletModel | null {
    return this.mode === "booklet" ? this.booklet : this.mode === "extras" ? this.card : null;
  }

  private replaceBook(old: BookletModel | null, pages: Face[], pageH: number, mode: ViewMode, keepSpread: boolean) {
    const keep = keepSpread ? (old?.spread ?? 0) : 0;
    if (old) {
      this.scene.remove(old.root);
      old.dispose();
    }
    if (!pages.length) return null;
    const b = new BookletModel(pages, pageH);
    b.setSpread(Math.min(keep, b.spreads));
    b.update(10);
    b.root.visible = this.mode === mode;
    this.scene.add(b.root);
    return b;
  }

  /** Rebuilds the booklet from its pages (front cover first). */
  setBooklet(pages: Face[], pageH: number) {
    this.lastRender = 0;
    this.booklet = this.replaceBook(this.booklet, pages, pageH, "booklet", true);
    this.afterBookChange();
  }

  /** Shows one extra (insert, card, postcard) as a sheet with a front and a back. */
  setCard(pages: Face[], pageH: number) {
    this.lastRender = 0;
    this.card = this.replaceBook(this.card, pages, pageH, "extras", false);
    this.afterBookChange();
    if (this.mode === "extras") this.view("front");
  }

  private afterBookChange() {
    this.placeGround();
    this.emitSpread();
  }

  setMode(mode: ViewMode) {
    this.lastRender = 0;
    if (mode === this.mode) return;
    this.mode = mode;
    if (this.model) this.model.root.visible = mode === "case";
    if (this.booklet) this.booklet.root.visible = mode === "booklet";
    if (this.card) this.card.root.visible = mode === "extras";
    for (const [m, sc] of this.scenes) sc.root.visible = m === mode;
    this.placeGround();
    this.emitSpread();
    this.view(mode === "case" ? "angle" : "front");
  }

  /** Replaces the scene shown in the "discs" or "layout" view. */
  setScene(mode: ViewMode, scene: Scene | null) {
    this.lastRender = 0;
    const old = this.scenes.get(mode);
    if (old) {
      this.scene.remove(old.root);
      old.dispose();
      this.scenes.delete(mode);
    }
    if (!scene) return;
    scene.root.visible = this.mode === mode;
    this.scenes.set(mode, scene);
    this.scene.add(scene.root);
  }

  hasScene(mode: ViewMode) {
    return this.scenes.has(mode);
  }

  /** Turns pages forward (+1) or back (-1), or jumps to spread `to`. */
  turnPage(delta: number, to?: number) {
    this.lastRender = 0;
    const book = this.book;
    if (!book) return;
    book.setSpread(to ?? book.spread + delta);
    this.emitSpread();
  }

  private emitSpread() {
    this.onSpread?.(this.book?.spread ?? 0, this.book?.spreads ?? 0);
  }

  private placeGround() {
    const h = this.book?.pageH ?? this.model?.size.H ?? 120;
    this.ground.position.y = -h / 2 - 0.05;
  }

  /** Sets how open the case is (0 closed … maxOpen); animates unless `instant`. */
  setOpen(t: number, instant = true) {
    this.lastRender = 0;
    this.openTarget = THREE.MathUtils.clamp(t, 0, this.model?.maxOpen ?? 1);
    if (instant) {
      this.open = this.openTarget;
      this.model?.setOpen(this.open);
      this.onOpenChange?.(this.open);
    }
  }

  /** Lighting preset and what the case stands on. */
  setLook(light: LightName, backdrop: BackdropName) {
    this.lastRender = 0;
    const L = {
      studio: { sun: 0xffffff, i: 1.6, pos: [180, 320, 260], hemi: 0.35, env: 0.85, exp: 1.05 },
      window: { sun: 0xfff1d6, i: 2.4, pos: [-420, 260, 120], hemi: 0.2, env: 0.55, exp: 1.0 },
      showcase: { sun: 0xffffff, i: 2.2, pos: [40, 520, 90], hemi: 0.12, env: 0.45, exp: 1.1 },
      night: { sun: 0x9db7ff, i: 1.1, pos: [260, 200, -300], hemi: 0.08, env: 0.25, exp: 0.95 },
    }[light];
    this.sun.color.set(L.sun);
    this.sun.intensity = L.i;
    this.sun.position.set(L.pos[0], L.pos[1], L.pos[2]);
    this.hemi.intensity = L.hemi;
    this.scene.environmentIntensity = L.env;
    this.renderer.toneMappingExposure = L.exp;

    this.floorMat?.map?.dispose();
    this.floorMat?.dispose();
    this.floorMat = null;
    const bgColors: Record<BackdropName, number | null> = { screen: null, wood: 0x1d140d, fabric: 0x161b24, light: 0xe8e3d8, dark: 0x111214 };
    const bg = bgColors[backdrop];
    this.scene.background = bg === null ? null : new THREE.Color(bg);
    if (backdrop === "screen") {
      this.ground.material = this.shadowMat;
    } else {
      const map = backdropTexture(backdrop);
      const color = backdrop === "light" ? 0xe8e3d8 : backdrop === "dark" ? 0x17181b : 0xffffff;
      this.floorMat = new THREE.MeshStandardMaterial({ map, color, roughness: backdrop === "wood" ? 0.55 : 0.92 });
      this.ground.material = this.floorMat;
      // Fade the floor into the background colour with distance.
      this.scene.fog = new THREE.Fog(bg ?? 0, 700, 2600);
    }
    if (backdrop === "screen") this.scene.fog = null;
    this.ground.receiveShadow = true;
  }

  setAutoRotate(on: boolean) {
    this.controls.autoRotate = on;
  }

  /** Where to look and from where, along `dir`, so the whole box is in view and centred, perspective included. */
  private fitBox(box: THREE.Box3, dir: THREE.Vector3) {
    const cam = this.camera.clone();
    const target = box.getCenter(new THREE.Vector3());
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
      (i) => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z),
    );
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    let dist = box.getSize(new THREE.Vector3()).length() / t;
    const p = new THREE.Vector3();
    for (let i = 0; i < 12; i++) {
      cam.position.copy(dir).multiplyScalar(dist).add(target);
      cam.lookAt(target);
      cam.updateMatrixWorld();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const c of corners) {
        p.copy(c).project(cam);
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
        y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
      }
      target
        .addScaledVector(p.setFromMatrixColumn(cam.matrixWorld, 0), ((x0 + x1) / 2) * t * cam.aspect * dist)
        .addScaledVector(p.setFromMatrixColumn(cam.matrixWorld, 1), ((y0 + y1) / 2) * t * dist);
      dist *= Math.max(x1 - x0, y1 - y0) / 2 / 0.9;
    }
    return { target, pos: dir.clone().multiplyScalar(dist).add(target) };
  }

  view(name: ViewName, animate = true) {
    this.lastRender = 0;
    if (!this.model) return;
    const sc = this.scenes.get(this.mode);
    if (sc) {
      const f = sc.frame;
      const floor = -this.model.size.H / 2;
      const steep = name === "angle" || name === "open";
      const layout = this.mode === "layout";
      // The layout is seen from above, a little toward the front, like a photo of a table.
      const dir = layout ? new THREE.Vector3(0, 1, steep ? 0.62 : 0.12) : steep ? new THREE.Vector3(-0.16, 0.3, 1) : new THREE.Vector3(0, 0.1, 1);
      const box = new THREE.Box3(
        new THREE.Vector3(f.x - f.w / 2, layout ? floor : -f.h / 2, f.z - f.d / 2),
        new THREE.Vector3(f.x + f.w / 2, layout ? floor + f.h : f.h / 2, f.z + f.d / 2),
      );
      const { target, pos } = this.fitBox(box, dir.normalize());
      if (!animate) {
        this.camera.position.copy(pos);
        this.controls.target.copy(target);
        this.tween = null;
        return;
      }
      this.tween = { from: this.camera.position.clone(), to: pos, tFrom: this.controls.target.clone(), tTo: target, start: performance.now() };
      return;
    }
    let { W, H } = this.model.size;
    const book = this.book;
    if (book) {
      W = book.pageW * (book.spreads === 1 ? 1.1 : 2);
      H = book.pageH;
      if (name === "open") name = "front";
    }
    // Distance at which a half-width × half-height box fills the view with some margin.
    const fit = (hw: number, hh: number) => {
      const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      return Math.max(hh / t, hw / (t * this.camera.aspect)) * 1.18;
    };
    const target = new THREE.Vector3(0, 0, 0);
    // Direction from the target to the camera, and the box that must fit.
    let dir: THREE.Vector3;
    let dist: number;
    switch (name) {
      case "front":
        dir = new THREE.Vector3(0, 0, 1);
        dist = fit(W / 2, H / 2);
        break;
      case "back":
        dir = new THREE.Vector3(0, 0, -1);
        dist = fit(W / 2, H / 2);
        break;
      case "spine":
        dir = new THREE.Vector3(-1, 0.04, 0.12);
        target.set(-W / 2, 0, 0);
        dist = fit(H * 0.3, H / 2);
        break;
      case "open":
        dir = new THREE.Vector3(0, 0.75, 1);
        target.set(this.model.openFrame.x, -H * 0.04, 0);
        dist = fit(this.model.openFrame.w * 0.51, H * 0.62);
        break;
      default:
        dir = new THREE.Vector3(-0.5, 0.18, 0.85);
        dist = fit(W * 0.72, H * 0.68);
    }
    const pos = dir.normalize().multiplyScalar(dist).add(target);
    if (name === "open") this.setOpen(Math.max(1, this.openTarget), false);
    if (!animate) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.tween = null;
      return;
    }
    this.tween = { from: this.camera.position.clone(), to: pos, tFrom: this.controls.target.clone(), tTo: target, start: performance.now() };
  }

  /**
   * Exports what is on screen (the case as it is opened now, or the booklet) as a binary glTF,
   * in metres, ready for phones, Blender or any 3D viewer.
   */
  async exportGlb(): Promise<Uint8Array> {
    const obj = this.scenes.get(this.mode)?.root ?? this.book?.root ?? this.model?.root;
    if (!obj) throw new Error(tr("err.nothingToExport"));
    const parent = obj.parent;
    const wrapper = new THREE.Group();
    wrapper.name = "Inlay";
    wrapper.scale.setScalar(0.001);
    // Stand it on the floor (y = 0) instead of around the centre.
    const box = new THREE.Box3().setFromObject(obj);
    wrapper.position.y = -box.min.y * 0.001;
    wrapper.add(obj);
    try {
      const out = await new GLTFExporter().parseAsync(wrapper, { binary: true, maxTextureSize: 2048, onlyVisible: true });
      return new Uint8Array(out as ArrayBuffer);
    } finally {
      parent?.add(obj);
    }
  }

  /**
   * Records a short video of the case: a turn from the 3/4 view while it opens stage by stage.
   * Returns the video file (MP4 where the browser engine can encode it, else WebM).
   */
  recordVideo(onProgress?: (p: number) => void, width = 1920, height = 1080): Promise<{ blob: Blob; ext: string }> {
    const model = this.model;
    if (!model || this.director) return Promise.reject(new Error(tr("err.nothingToRecord")));
    const mime = ["video/mp4;codecs=avc1.640028", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((m) =>
      MediaRecorder.isTypeSupported(m),
    );
    if (!mime) return Promise.reject(new Error(tr("err.noVideo")));
    const ext = mime.startsWith("video/mp4") ? "mp4" : "webm";

    // Render at a fixed video size with an opaque backdrop like the on-screen one.
    const pr = this.renderer.getPixelRatio();
    const saved = { pos: this.camera.position.clone(), target: this.controls.target.clone(), open: this.open, bg: this.scene.background };
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const bgc = document.createElement("canvas");
    bgc.width = 512;
    bgc.height = 288;
    const g = bgc.getContext("2d")!;
    const grad = g.createRadialGradient(256, 110, 10, 256, 144, 330);
    grad.addColorStop(0, "#3b4a44");
    grad.addColorStop(0.48, "#222a27");
    grad.addColorStop(1, "#0f1311");
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 288);
    const bgTex = new THREE.CanvasTexture(bgc);
    bgTex.colorSpace = THREE.SRGBColorSpace;
    if (!saved.bg) this.scene.background = bgTex;

    const { W, H } = model.size;
    const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const fit = (hw: number, hh: number) => Math.max(hh / t, hw / (t * this.camera.aspect)) * 1.18;
    const closed = { target: new THREE.Vector3(0, 0, 0), dist: fit(W * 0.72, H * 0.68), theta: -0.55, phi: Math.PI / 2 - 0.2 };
    const opened = {
      target: new THREE.Vector3(model.openFrame.x, -H * 0.04, 0),
      dist: fit(model.openFrame.w * 0.51, H * 0.62),
      theta: 0.08,
      phi: Math.PI / 2 - 0.62,
    };
    const stages = model.maxOpen;
    const intro = 1.4;
    const perStage = 1.5;
    const hold = 1.8;
    const total = intro + stages * perStage + hold;
    const smooth = (x: number) => x * x * (3 - 2 * x);

    return new Promise((resolve, reject) => {
      const stream = this.renderer.domElement.captureStream(30);
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 14_000_000 });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      let timer = 0;
      const restore = () => {
        clearInterval(timer);
        this.director = null;
        this.scene.background = saved.bg;
        bgTex.dispose();
        this.renderer.setPixelRatio(pr);
        this.resize();
        this.camera.position.copy(saved.pos);
        this.controls.target.copy(saved.target);
        this.setOpen(saved.open, true);
        this.controls.update();
        this.renderer.render(this.scene, this.camera);
      };
      rec.onstop = () => {
        restore();
        resolve({ blob: new Blob(chunks, { type: mime.split(";")[0] }), ext });
      };
      rec.onerror = (e) => {
        restore();
        reject(e);
      };
      let t0 = -1;
      this.director = (now) => {
        if (t0 < 0) t0 = now;
        const sec = (now - t0) / 1000;
        const p = smooth(THREE.MathUtils.clamp((sec - intro) / (stages * perStage), 0, 1));
        // Gentle drift during the intro, then glide to the open framing.
        const drift = smooth(THREE.MathUtils.clamp(sec / intro, 0, 1)) * 0.18;
        const target = closed.target.clone().lerp(opened.target, p);
        const s = new THREE.Spherical(
          THREE.MathUtils.lerp(closed.dist, opened.dist, p),
          THREE.MathUtils.lerp(closed.phi, opened.phi, p),
          THREE.MathUtils.lerp(closed.theta + drift, opened.theta, p),
        );
        this.camera.position.setFromSpherical(s).add(target);
        this.camera.lookAt(target);
        this.controls.target.copy(target);
        // Open one stage after another, each with its own ease.
        const raw = THREE.MathUtils.clamp((sec - intro) / perStage, 0, stages);
        const k = Math.floor(raw);
        this.open = Math.min(stages, k + smooth(raw - k));
        model.setOpen(this.open);
        onProgress?.(Math.min(1, sec / total));
        if (sec >= total && rec.state === "recording") rec.stop();
      };
      rec.start(250);
      // Frames come from a timer, not requestAnimationFrame, so recording keeps going
      // even when the window is not focused.
      timer = window.setInterval(() => {
        this.director?.(performance.now());
        this.renderer.render(this.scene, this.camera);
      }, 1000 / 30);
    });
  }

  /** Renders a PNG at `scale` × the current canvas size. */
  async screenshot(scale = 2): Promise<Uint8Array> {
    const pr = this.renderer.getPixelRatio();
    const { clientWidth: w, clientHeight: h } = this.host;
    const factor = Math.min(scale, 8192 / (Math.max(w, h) * pr)) * pr;
    this.renderer.setPixelRatio(factor);
    this.renderer.setSize(w, h, false);
    this.renderer.render(this.scene, this.camera);
    const url = this.renderer.domElement.toDataURL("image/png");
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    const bin = atob(url.split(",")[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  dispose() {
    this.follow(null);
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    this.model?.dispose();
    this.booklet?.dispose();
    this.card?.dispose();
    for (const sc of this.scenes.values()) sc.dispose();
    this.scene.environment?.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    // Browsers allow a few WebGL contexts at a time: give this one back now.
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  private resize() {
    this.lastRender = 0;
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const turning = this.book?.update(dt) ?? false;
    if (this.leader) {
      const L = this.leader;
      this.camera.position.copy(L.camera.position);
      this.controls.target.copy(L.controls.target);
      this.camera.lookAt(this.controls.target);
      const t = Math.min(L.open, this.model?.maxOpen ?? 0);
      if (Math.abs(t - this.open) > 0.0005) {
        this.open = this.openTarget = t;
        this.model?.setOpen(t);
      }
      this.renderer.render(this.scene, this.camera);
      return;
    }
    if (this.director) return; // the recorder draws its own frames
    let busy = turning || !!this.tween || this.controls.autoRotate;
    if (Math.abs(this.open - this.openTarget) > 0.0005) {
      busy = true;
      this.open += (this.openTarget - this.open) * 0.12;
      if (Math.abs(this.open - this.openTarget) < 0.002) this.open = this.openTarget;
      this.model?.setOpen(this.open);
      this.onOpenChange?.(this.open);
    }
    if (this.tween) {
      const tw = this.tween;
      const k = Math.min(1, (performance.now() - tw.start) / 650);
      const e = 1 - Math.pow(1 - k, 3);
      // Orbit around the target instead of cutting straight through the case.
      this.controls.target.lerpVectors(tw.tFrom, tw.tTo, e);
      const a = new THREE.Spherical().setFromVector3(tw.from.clone().sub(tw.tFrom));
      const b = new THREE.Spherical().setFromVector3(tw.to.clone().sub(tw.tTo));
      let dTheta = b.theta - a.theta;
      if (dTheta > Math.PI) dTheta -= 2 * Math.PI;
      if (dTheta < -Math.PI) dTheta += 2 * Math.PI;
      const s = new THREE.Spherical(
        THREE.MathUtils.lerp(a.radius, b.radius, e),
        THREE.MathUtils.lerp(a.phi, b.phi, e),
        a.theta + dTheta * e,
      );
      this.camera.position.setFromSpherical(s).add(this.controls.target);
      if (k >= 1) this.tween = null;
    }
    if (this.controls.update()) busy = true;
    // When nothing moves, redraw only a few times a second (late textures still show up):
    // the page stays smooth while scrolling the lists.
    if (busy || this.followers > 0 || now - this.lastRender > 250) {
      this.renderer.render(this.scene, this.camera);
      this.lastRender = now;
    }
  };
  private lastRender = 0;
  /** Viewers copying this one's camera need a fresh frame from it every frame. */
  followers = 0;
}
