# Contributing to Inlay

Bug reports and ideas are welcome in [issues](https://github.com/TonyMontania/Inlay/issues), in English or Spanish. For code, open a pull request against `main`: the Check workflow runs the type check, the tests and the lints.

## Running locally

You need [Node.js](https://nodejs.org/) 22+ and [Rust](https://rustup.rs/) (stable). On Linux, also:

```bash
sudo apt install libwebkit2gtk-4.1-dev librsvg2-dev patchelf
```

```bash
npm install
npm run tauri dev                          # the app
npm run dev                                # only the interface, in a browser: http://localhost:1440
npx tauri build --bundles nsis,msi         # Windows installers (app,dmg on macOS · deb,rpm,appimage on Linux)
```

In the browser, `await __inlay.sample("cd")` in the console loads a test album (also `dvd`, `bluray`, `vinyl`, `cassette`). Tidy folders and the reloading of edited scans need the desktop app.

On Windows, `LNK1104` from the linker means the project's path is too long: use a shorter folder, or set `CARGO_TARGET_DIR`.

## Tests and checks

```bash
npm run check                              # types, Svelte, unused code
npm test                                   # recognition of names, sizes, Tidy folders, languages
cd src-tauri
cargo test
cargo fmt --check
cargo clippy --all-targets -- -D warnings
```

## Structure

| Path | What's there |
| --- | --- |
| `src/App.svelte` | The window: sidebar, screen, buttons, and what happens when an album opens |
| `src/lib/cases.ts` | Kinds of packaging, their parts and sizes in mm, and how file names are recognized |
| `src/lib/parts.ts`, `scenes.ts` | The 3D models, in mm; the Discs and Tabletop views |
| `src/lib/viewer.ts` | Camera, light, opening, captures, video, `.glb` |
| `src/lib/discfit.ts`, `obifold.ts`, `cutout.ts`, `tweak.ts` | Finding the disc and the obi's folds, transparent backgrounds, adjustments |
| `src/lib/Library.svelte`, `Shelf3D.svelte` | The library and its 3D shelf |
| `src/lib/organize.ts` | The names Tidy folders gives |
| `src/lib/printpdf.ts` | The print template |
| `src/lib/albums.ts` | What is saved about each album |
| `src/lib/i18n.svelte.ts`, `lang/` | The interface's languages |
| `src-tauri/src/lib.rs` | Reading folders, renaming, saving |
| `dev/` | The pictures for the README and the social preview |

## Languages

Every text is in `src/lib/lang/en.ts` and `es.ts`, with the same keys (a test checks it). Part names (`Front`, `Back Tray`…) stay in English in every language, because they are also file names.

## README pictures

With `npm run dev` running, `node dev/screenshots.mjs` takes them in Edge or Chrome, with a made-up album or, with `--album=<folder>`, with your own scans; `python dev/make_social.py` makes the social preview. Please don't add album scans to the repository: the artwork belongs to its owners.

## Releases

1. Set the version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, and write its `## v<version>` section in `CHANGELOG.md`.
2. To try the builds first, run the **Release** workflow by hand: it leaves the files in the run and publishes nothing.
3. Create a draft release for the tag and push the tag:

```bash
gh release create v0.1.0 --draft --title v0.1.0 --notes "…"   # so the release is yours, not the bot's
git tag v0.1.0 && git push origin v0.1.0
```

The workflow builds every package, opens the app on each system, and only if all of that works fills the draft and publishes it.

## Style

- Rust: `cargo fmt`, no clippy warnings. TypeScript: small functions, comments that explain *why*.
- Interface texts short and plain.
