<div align="center">

<img src="docs/logo.png" width="96" alt="Inlay logo">

# Inlay

**English** · [Español](README.es.md)

**Your scans, back in their case. In 3D.**

Drop in a folder of album scans · get the real case, with its booklet, discs, spines and obi · open it, turn it, flip through it

[![Download](https://img.shields.io/badge/Download-latest%20release-d9471c?style=for-the-badge)](https://github.com/TonyMontania/Inlay/releases/latest)

[![Latest release](https://img.shields.io/github/v/release/TonyMontania/Inlay?color=d9471c&label=release)](https://github.com/TonyMontania/Inlay/releases/latest)
[![Release date](https://img.shields.io/github/release-date/TonyMontania/Inlay?color=d9471c&label=released)](https://github.com/TonyMontania/Inlay/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/TonyMontania/Inlay/total?color=d9471c)](https://github.com/TonyMontania/Inlay/releases)
[![Check](https://github.com/TonyMontania/Inlay/actions/workflows/check.yml/badge.svg)](https://github.com/TonyMontania/Inlay/actions/workflows/check.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-d9471c)](LICENSE)

![Platform: Windows · macOS · Linux](https://img.shields.io/badge/platform-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-informational)
![Local-first](https://img.shields.io/badge/local--first-no%20account%20%C2%B7%20no%20telemetry-success)
[![Built with Tauri](https://img.shields.io/badge/built%20with-Tauri%202%20%2B%20Svelte%205-24C8DB?logo=tauri&logoColor=white)](https://tauri.app/)
[![GitHub stars](https://img.shields.io/github/stars/TonyMontania/Inlay?style=social)](https://github.com/TonyMontania/Inlay/stargazers)

</div>

- **It knows what each scan is** — `Front`, `Back`, `Disc 2`, `Booklet 04-05`, `Obi`… are recognized by name, folder and shape, and go where they belong.
- **A real case, to the millimetre** — jewel cases, digipaks, steelbooks, gatefold LPs, cassettes: 26 kinds of packaging that open the way they do in your hands.
- **Your whole collection on a shelf** — a 3D shelf with the real spines and obis. Pull one out, open it.
- **Yours, offline** — no accounts, no cloud, no telemetry. Your scans stay in your folders.

<p align="center">
  <img width="1280" alt="Inlay — a three-disc case with its obi, built from scans" src="docs/screenshots/case.webp" />
</p>

## Contents

- [Install](#install)
- [See it in action](#see-it-in-action)
- [Why Inlay?](#why-inlay)
- [Features](#features)
- [Cases it builds](#cases-it-builds)
- [Naming your scans](#naming-your-scans)
- [Storage](#storage)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Privacy](#privacy)
- [Credits](#credits)
- [License](#license)

## Install

| OS | Quickest way |
| --- | --- |
| **Windows** | [`-setup.exe` installer](https://github.com/TonyMontania/Inlay/releases/latest) — or the portable `.zip` |
| **macOS** | [`.dmg`](https://github.com/TonyMontania/Inlay/releases/latest) — `aarch64` for Apple Silicon, `x64` for Intel |
| **Linux** | [`.AppImage`](https://github.com/TonyMontania/Inlay/releases/latest), `.deb` or `.rpm` |

Builds are unsigned, so Windows SmartScreen and macOS Gatekeeper show a one-time warning on first launch. Details for every package are below.

<details>
<summary><b>Windows — all packages</b></summary>

| Package | File | Command | Notes |
| --- | --- | --- | --- |
| **NSIS installer** | `Inlay_<version>_x64-setup.exe` | double-click | Per-user, no admin. Recommended default. |
| **MSI installer** | `Inlay_<version>_x64_en-US.msi` | `msiexec /i Inlay_<version>_x64_en-US.msi /qb` | For group-policy / SCCM / Intune rollouts. |
| **Portable ZIP** | `Inlay_<version>_windows-portable.zip` | extract, run `Inlay.exe` | Anywhere: a folder, another drive, a USB stick. Windows 10 21H2+ and every Windows 11 already have WebView2; on older builds install once the [Evergreen runtime](https://developer.microsoft.com/microsoft-edge/webview2/). |

</details>

<details>
<summary><b>macOS — all packages</b></summary>

| Package | File | Command | Notes |
| --- | --- | --- | --- |
| **DMG (Apple Silicon)** | `Inlay_<version>_aarch64.dmg` | drag to Applications | For M1 / M2 / M3 / M4 Macs. |
| **DMG (Intel)** | `Inlay_<version>_x64.dmg` | drag to Applications | For pre-Apple-Silicon Macs. |

If macOS says Inlay can't be opened, run once from the Terminal:

```bash
xattr -cr /Applications/Inlay.app
open /Applications/Inlay.app
```

It clears the quarantine flag Gatekeeper set on the download.

</details>

<details>
<summary><b>Linux — all packages</b></summary>

| Package | File | Command | Notes |
| --- | --- | --- | --- |
| **AppImage** | `Inlay_<version>_amd64.AppImage` | `chmod +x Inlay_<version>_amd64.AppImage && ./Inlay_<version>_amd64.AppImage` | Universal. Debian / Ubuntu 22.04+ need `libfuse2` (`sudo apt install libfuse2`). No FUSE? Add `--appimage-extract-and-run`. AppImageUpdate works with it. |
| **Debian package** | `Inlay_<version>_amd64.deb` | `sudo apt install ./Inlay_<version>_amd64.deb` | Debian, Ubuntu, Mint, Pop!_OS, elementary. |
| **RPM package** | `Inlay-<version>-1.x86_64.rpm` | `sudo dnf install ./Inlay-<version>-1.x86_64.rpm` | Fedora, RHEL, Rocky, Alma, openSUSE. |

</details>

Inlay is developed and used on Windows. The macOS and Linux builds come from the same code but get less testing: [reports](https://github.com/TonyMontania/Inlay/issues) are welcome.

Building from source? See [CONTRIBUTING.md](CONTRIBUTING.md#running-locally).

## See it in action

<img width="1920" alt="Inlay — the case open, with the booklet and the first disc" src="docs/screenshots/open.webp" />

*Open the case step by step: the lid, each flip tray, and the discs coming out to show what is behind them.*

<img width="1920" alt="Inlay — everything in the album laid out on a table" src="docs/screenshots/layout.webp" />

*Tabletop — everything in the box laid out, like the photos of a collector's edition.*

<img width="1920" alt="Inlay — the 3D shelf with the spines of a collection" src="docs/screenshots/library.webp" />

*The library as a 3D shelf. Click to pull a case out, double-click to open it.*

<details>
<summary><b>More: booklet, discs on their stands, the name guide</b></summary>

<img width="1920" alt="Inlay — flipping through the booklet" src="docs/screenshots/booklet.webp" />
<img width="1920" alt="Inlay — the discs out of the case, on stands" src="docs/screenshots/discs.webp" />
<img width="1920" alt="Inlay — the guide with the name of each part" src="docs/screenshots/guide.webp" />

</details>

*In the pictures: VA-11 HALL-A Complete Sound Collection, music by Garoad for the game by Sukeban Games. Its artwork belongs to its owners and is only here to show the app. The other albums on the shelf are made up.*

## Why Inlay?

| | Image viewer | 3D mockup template | **Inlay** |
| --- | :---: | :---: | :---: |
| Shows all your scans | ✓ | — | ✓ |
| Puts each one in its place by itself | — | — | ✓ |
| Real sizes: spines, trays, obi, slipcase | — | Varies | ✓ |
| Opens, flips and takes the discs out | — | Rarely | ✓ |
| Straightens, crops and cuts out the scans | Some | — | ✓ |
| Your whole collection in one place | Folders | — | ✓ |
| Works offline, no account | ✓ | Varies | ✓ |
| Free and open source | Varies | Rarely | ✓ |

## Features

<table>
<tr>
<td width="33%" valign="top">

**Look**

- **Opens in steps** — lid, flip trays, panels, and the discs out
- **Booklet** you flip page by page; two-page scans are split by themselves
- **Extras** — inserts, cards, postcards, posters, front and back
- **Discs** view — each one on an acrylic stand
- **Tabletop** view — everything laid out
- **Clear trays**, so you see the inlay and the edge of each disc
- **Obi, slipcase, stickers**, spine cards
- **Light and backdrop** — studio, window, showcase, night; wood, fabric or plain
- **Compare** two editions side by side, turning together

</td>
<td width="33%" valign="top">

**Fix**

- **Drag** a scan to the part it belongs to, or right-click → *Move to*
- **Crop and straighten**, by 0.1°, with automatic removal of scanner borders
- **Discs fit themselves** — the disc is found in the scan, and the white around it is cleared
- **Transparent background** for stickers and die-cut parts, with a brush for what must stay
- **Adjust each part** — zoom, move, tilt, mirror, brightness, contrast, saturation
- **Obi folds** found by themselves, or set with two lines
- **Missing spines** made from the folder's name
- **Edited a scan elsewhere?** It reloads by itself
- The original files are never changed

</td>
<td width="33%" valign="top">

**Keep and share**

- **Each album is remembered** — case, parts, crops, options
- **Library** — covers grid or 3D shelf, with search
- **Editions** — JP, EU, US… subfolders in one album
- **Tidy folders** — renames your scans to clear names, shows you first, and can **undo**
- **Capture** — PNG at twice the size
- **Video** — the case turning and opening, 1920×1080
- **3D model** — `.glb` in real size, for Blender or a phone
- **Print template** — PDF at real size, with cut and fold marks
- **English and Spanish**
- **Portable**

</td>
</tr>
</table>

## Cases it builds

| | Kinds | Discs |
| --- | --- | :---: |
| **CD** | Jewel case, fatbox, slim, CD single, Super Jewel Box, digipak, card sleeve, digisleeve, mini LP, mediabook | 1–4 |
| **DVD** | Keep case, slim, multi-disc, snapper, digibook, steelbook | 1–6 |
| **Blu-ray** | Keep case, slim, multi-disc, digibook, steelbook | 1–6 |
| **Vinyl** | LP 12", gatefold, 10", 7" single | 1–2 |
| **Cassette** | Norelco case with J-card | 1 |

## Naming your scans

Any folder works. These names, the ones scanning communities use, are recognized right away; capitals, dashes and the extension don't matter:

```
Artist - Album/
  Front.jpg              Back.jpg             Back Tray.jpg
  Disc 1.jpg             Disc 1 Matrix.jpg    Disc 2.jpg
  Booklet Page 02-03.jpg Booklet Page 04.jpg  Booklet Back.jpg
  Obi.jpg                Slipcase Front.jpg   Insert 1 Front.jpg
```

- **Subfolders** count too: `CD2/Disc.jpg` is Disc 2, everything in `Booklet/` is a page.
- **Vinyl and cassettes**: `Side A`, `Side B`, `Record 2 Side A`, `Inner Sleeve`, `J-Card`, `Tape Side A`.
- What isn't recognized is marked with a `?`. The **Guide** button shows every name with a drawing of its part.
- An `Artist - Album` folder name is what goes on spines that have no scan.

## Storage

Your scans are only read. The one thing that touches them is **Tidy folders**, which renames them after showing you the list, never deletes anything and can be undone.

What Inlay saves — each album's setup, and the settings — lives in `inlay-data/` next to the program. If it can't write there, and always on macOS, it goes to the system's folder:

| | |
| --- | --- |
| **Windows** | `%LOCALAPPDATA%\Inlay\` |
| **macOS** | `~/Library/Application Support/Inlay/` |
| **Linux** | `~/.local/share/Inlay/` |

## Keyboard shortcuts

- **Space** / **Shift+Space** — open / close one step · **← →** — step, or turn pages · **Home / End** — start / end
- **1–5** — 3/4, front, back, spine, open
- **C** case · **B** booklet · **E** extras · **D** discs · **T** tabletop
- **R** — spin · **F** — full view · **K** — compare
- **P** — capture · **V** — video · **M** — 3D model · **I** — print template
- **O** — open folder · **L** — library · **G** — guide

## Privacy

- **No accounts, no telemetry, no analytics.** Inlay makes no network requests at all, not even to look for updates.
- Your scans and everything made from them stay on your computer.

## Credits

- 3D: [three.js](https://threejs.org/) · App: [Tauri](https://tauri.app/), [Svelte](https://svelte.dev/)
- Packaging sizes and kinds: Wikipedia's [Optical disc packaging](https://en.wikipedia.org/wiki/Optical_disc_packaging)

## License

[MIT](LICENSE)

---

<div align="center">

**If Inlay is useful to you, a ⭐ on the repo helps other people find it.**

</div>

- Bugs / ideas → [issues](https://github.com/TonyMontania/Inlay/issues)
- Building from source / contributing → [CONTRIBUTING.md](CONTRIBUTING.md)
- What changed → [CHANGELOG.md](CHANGELOG.md)
