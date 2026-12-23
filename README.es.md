<div align="center">

<img src="docs/logo.png" width="96" alt="Logo de Inlay">

# Inlay

[English](README.md) · **Español**

**Tus scans, de vuelta en su caja. En 3D.**

Soltá la carpeta con los scans de un álbum · aparece la caja de verdad, con su booklet, discos, lomos y obi · abrila, girala, hojeala

[![Descargar](https://img.shields.io/badge/Descargar-%C3%BAltima%20versi%C3%B3n-d9471c?style=for-the-badge)](https://github.com/TonyMontania/Inlay/releases/latest)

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

- **Sabe qué es cada scan** — `Front`, `Back`, `Disc 2`, `Booklet 04-05`, `Obi`… se reconocen por el nombre, la carpeta y la forma, y van a su lugar.
- **Una caja real, al milímetro** — jewel cases, digipaks, steelbooks, vinilos gatefold, cassettes: 26 tipos de caja que se abren como en la mano.
- **Toda tu colección en un estante** — un estante 3D con los lomos y los obis reales. Sacá una y abrila.
- **Tuyo y sin conexión** — sin cuentas, sin nube, sin telemetría. Tus scans quedan en tus carpetas.

<p align="center">
  <img width="1280" alt="Inlay — una caja de tres discos con su obi, armada con scans" src="docs/screenshots/case.webp" />
</p>

## Contenido

- [Instalar](#instalar)
- [Miralo en acción](#miralo-en-acción)
- [¿Por qué Inlay?](#por-qué-inlay)
- [Funciones](#funciones)
- [Las cajas que arma](#las-cajas-que-arma)
- [Cómo nombrar los scans](#cómo-nombrar-los-scans)
- [Dónde guarda los datos](#dónde-guarda-los-datos)
- [Atajos de teclado](#atajos-de-teclado)
- [Privacidad](#privacidad)
- [Créditos](#créditos)
- [Licencia](#licencia)

## Instalar

| Sistema | Lo más rápido |
| --- | --- |
| **Windows** | [Instalador `-setup.exe`](https://github.com/TonyMontania/Inlay/releases/latest) — o el `.zip` portable |
| **macOS** | [`.dmg`](https://github.com/TonyMontania/Inlay/releases/latest) — `aarch64` para Apple Silicon, `x64` para Intel |
| **Linux** | [`.AppImage`](https://github.com/TonyMontania/Inlay/releases/latest), `.deb` o `.rpm` |

Los programas no están firmados: Windows SmartScreen y macOS Gatekeeper muestran un aviso la primera vez. Abajo está el detalle de cada paquete.

<details>
<summary><b>Windows — todos los paquetes</b></summary>

| Paquete | Archivo | Comando | Notas |
| --- | --- | --- | --- |
| **Instalador NSIS** | `Inlay_<version>_x64-setup.exe` | doble clic | Solo para tu usuario, sin permisos de administrador. El recomendado. |
| **Instalador MSI** | `Inlay_<version>_x64_en-US.msi` | `msiexec /i Inlay_<version>_x64_en-US.msi /qb` | Para instalar en muchas PC (directivas de grupo, SCCM, Intune). |
| **ZIP portable** | `Inlay_<version>_windows-portable.zip` | extraer y abrir `Inlay.exe` | Donde quieras: una carpeta, otro disco, un pendrive. Windows 10 21H2+ y Windows 11 ya traen WebView2; en versiones anteriores instalá una vez el [Evergreen runtime](https://developer.microsoft.com/microsoft-edge/webview2/). |

</details>

<details>
<summary><b>macOS — todos los paquetes</b></summary>

| Paquete | Archivo | Comando | Notas |
| --- | --- | --- | --- |
| **DMG (Apple Silicon)** | `Inlay_<version>_aarch64.dmg` | arrastrar a Aplicaciones | Para Macs M1 / M2 / M3 / M4. |
| **DMG (Intel)** | `Inlay_<version>_x64.dmg` | arrastrar a Aplicaciones | Para Macs anteriores, con Intel. |

Si macOS dice que Inlay no se puede abrir, ejecutá una vez en la Terminal:

```bash
xattr -cr /Applications/Inlay.app
open /Applications/Inlay.app
```

Quita la marca de cuarentena que Gatekeeper le pone a la descarga.

</details>

<details>
<summary><b>Linux — todos los paquetes</b></summary>

| Paquete | Archivo | Comando | Notas |
| --- | --- | --- | --- |
| **AppImage** | `Inlay_<version>_amd64.AppImage` | `chmod +x Inlay_<version>_amd64.AppImage && ./Inlay_<version>_amd64.AppImage` | Universal. Debian / Ubuntu 22.04+ necesitan `libfuse2` (`sudo apt install libfuse2`). ¿Sin FUSE? Agregá `--appimage-extract-and-run`. Funciona con AppImageUpdate. |
| **Paquete Debian** | `Inlay_<version>_amd64.deb` | `sudo apt install ./Inlay_<version>_amd64.deb` | Debian, Ubuntu, Mint, Pop!_OS, elementary. |
| **Paquete RPM** | `Inlay-<version>-1.x86_64.rpm` | `sudo dnf install ./Inlay-<version>-1.x86_64.rpm` | Fedora, RHEL, Rocky, Alma, openSUSE. |

</details>

Inlay se desarrolla y se usa en Windows. Las versiones de macOS y Linux salen del mismo código pero están menos probadas: los [avisos](https://github.com/TonyMontania/Inlay/issues) son bienvenidos.

¿Querés compilarlo? Mirá [CONTRIBUTING.md](CONTRIBUTING.md#running-locally) (en inglés).

## Miralo en acción

<img width="1920" alt="Inlay — la caja abierta, con el booklet y el primer disco" src="docs/screenshots/open.webp" />

*La caja se abre por pasos: la tapa, cada bandeja, y los discos que salen para mostrar lo que hay detrás.*

<img width="1920" alt="Inlay — todo el contenido del álbum sobre una mesa" src="docs/screenshots/layout.webp" />

*Todo — el contenido completo de la caja a la vista, como en las fotos de las ediciones de colección.*

<img width="1920" alt="Inlay — el estante 3D con los lomos de una colección" src="docs/screenshots/library.webp" />

*La biblioteca como estante 3D. Un clic saca la caja; doble clic la abre.*

<details>
<summary><b>Más: el booklet, los discos en sus soportes, la guía de nombres</b></summary>

<img width="1920" alt="Inlay — hojeando el booklet" src="docs/screenshots/booklet.webp" />
<img width="1920" alt="Inlay — los discos afuera de la caja, en soportes" src="docs/screenshots/discs.webp" />
<img width="1920" alt="Inlay — la guía con el nombre de cada parte" src="docs/screenshots/guide.webp" />

</details>

*En las imágenes: VA-11 HALL-A Complete Sound Collection, música de Garoad para el juego de Sukeban Games. El arte es de sus dueños y está solo para mostrar la app. Los demás álbumes del estante son inventados.*

## ¿Por qué Inlay?

| | Visor de imágenes | Plantilla 3D | **Inlay** |
| --- | :---: | :---: | :---: |
| Muestra todos tus scans | ✓ | — | ✓ |
| Pone cada uno en su lugar solo | — | — | ✓ |
| Medidas reales: lomos, bandejas, obi, funda | — | Según cuál | ✓ |
| Se abre, se hojea y saca los discos | — | Rara vez | ✓ |
| Endereza, recorta y quita el fondo | Algunos | — | ✓ |
| Toda tu colección en un lugar | Carpetas | — | ✓ |
| Sin conexión y sin cuenta | ✓ | Según cuál | ✓ |
| Gratis y de código abierto | Según cuál | Rara vez | ✓ |

## Funciones

<table>
<tr>
<td width="33%" valign="top">

**Mirar**

- **Se abre por pasos** — tapa, bandejas, paneles y los discos afuera
- **Booklet** que se hojea; los scans de dos páginas se parten solos
- **Extras** — inserts, tarjetas, postales y posters, de los dos lados
- Vista **Discos** — cada uno en un soporte de acrílico
- Vista **Todo** — el contenido completo a la vista
- **Bandejas transparentes**, para ver el inlay y el borde de cada disco
- **Obi, funda, stickers** y tarjetas con lomo
- **Luz y fondo** — estudio, ventana, vitrina, noche; madera, tela o liso
- **Comparar** dos ediciones lado a lado, girando juntas

</td>
<td width="33%" valign="top">

**Corregir**

- **Arrastrá** un scan a su parte, o clic derecho → *Mover a*
- **Recortar y enderezar** de a 0,1°, quitando solo los bordes del escáner
- **Los discos se ajustan solos** — encuentra el disco en el scan y limpia el blanco de alrededor
- **Fondo transparente** para stickers y troquelados, con un pincel para lo que tiene que quedar
- **Ajustes por parte** — zoom, mover, inclinar, espejo, brillo, contraste, saturación
- **Pliegues del obi** detectados solos, o marcados con dos barras
- **Lomos que faltan** hechos con el nombre de la carpeta
- **¿Editaste un scan en otro programa?** Se recarga solo
- Los archivos originales nunca cambian

</td>
<td width="33%" valign="top">

**Guardar y compartir**

- **Recuerda cada álbum** — caja, partes, recortes, opciones
- **Biblioteca** — tapas o estante 3D, con búsqueda
- **Ediciones** — subcarpetas JP, EU, US… en un mismo álbum
- **Ordenar carpetas** — renombra tus scans con nombres claros, te muestra antes el resultado y se puede **deshacer**
- **Captura** — PNG al doble de tamaño
- **Video** — la caja girando y abriéndose, 1920×1080
- **Modelo 3D** — `.glb` a tamaño real, para Blender o el celular
- **Plantilla para imprimir** — PDF a tamaño real, con marcas de corte y pliegue
- **Español e inglés**
- **Portable**

</td>
</tr>
</table>

## Las cajas que arma

| | Tipos | Discos |
| --- | --- | :---: |
| **CD** | Jewel case, fatbox, slim, CD single, Super Jewel Box, digipak, sobre de cartón, digisleeve, mini LP, mediabook | 1–4 |
| **DVD** | Keep case, slim, multidisco, snapper, digibook, steelbook | 1–6 |
| **Blu-ray** | Keep case, slim, multidisco, digibook, steelbook | 1–6 |
| **Vinilo** | LP 12", gatefold, 10", single 7" | 1–2 |
| **Cassette** | Caja Norelco con J-card | 1 |

## Cómo nombrar los scans

Sirve cualquier carpeta. Estos nombres, los que usan las comunidades de scans, se reconocen al instante; las mayúsculas, los guiones y la extensión no importan:

```
Artista - Álbum/
  Front.jpg              Back.jpg             Back Tray.jpg
  Disc 1.jpg             Disc 1 Matrix.jpg    Disc 2.jpg
  Booklet Page 02-03.jpg Booklet Page 04.jpg  Booklet Back.jpg
  Obi.jpg                Slipcase Front.jpg   Insert 1 Front.jpg
```

- **Las subcarpetas** también cuentan: `CD2/Disc.jpg` es el Disc 2, y todo lo que está en `Booklet/` es una página.
- **Vinilos y cassettes**: `Side A`, `Side B`, `Record 2 Side A`, `Inner Sleeve`, `J-Card`, `Tape Side A`.
- Lo que no reconoce queda marcado con un `?`. El botón **Guía** muestra cada nombre con un dibujo de su parte.
- El nombre de carpeta `Artista - Álbum` es lo que se imprime en los lomos que no tienen scan.

## Dónde guarda los datos

Tus scans solo se leen. Lo único que los toca es **Ordenar carpetas**, que los renombra después de mostrarte la lista, nunca borra nada y se puede deshacer.

Lo que guarda Inlay (cómo dejaste cada álbum y las opciones) va en `inlay-data/`, al lado del programa. Si ahí no puede escribir, y siempre en macOS, va a la carpeta del sistema:

| | |
| --- | --- |
| **Windows** | `%LOCALAPPDATA%\Inlay\` |
| **macOS** | `~/Library/Application Support/Inlay/` |
| **Linux** | `~/.local/share/Inlay/` |

## Atajos de teclado

- **Espacio** / **Shift+Espacio** — abrir / cerrar un paso · **← →** — paso a paso, o pasar páginas · **Inicio / Fin** — principio / final
- **1–5** — 3/4, frente, dorso, lomo, abierta
- **C** caja · **B** booklet · **E** extras · **D** discos · **T** todo
- **R** — giro · **F** — vista completa · **K** — comparar
- **P** — captura · **V** — video · **M** — modelo 3D · **I** — plantilla para imprimir
- **O** — abrir carpeta · **L** — biblioteca · **G** — guía

## Privacidad

- **Sin cuentas, sin telemetría, sin estadísticas.** Inlay no se conecta a internet para nada, ni siquiera para buscar actualizaciones.
- Tus scans y todo lo que hagas con ellos quedan en tu computadora.

## Créditos

- 3D: [three.js](https://threejs.org/) · App: [Tauri](https://tauri.app/), [Svelte](https://svelte.dev/)
- Medidas y tipos de caja: [Optical disc packaging](https://en.wikipedia.org/wiki/Optical_disc_packaging), de Wikipedia

## Licencia

[MIT](LICENSE)

---

<div align="center">

**Si Inlay te sirve, una ⭐ en el repositorio ayuda a que otros lo encuentren.**

</div>

- Errores / ideas → [issues](https://github.com/TonyMontania/Inlay/issues)
- Compilar / colaborar → [CONTRIBUTING.md](CONTRIBUTING.md) (en inglés)
- Qué cambió → [CHANGELOG.md](CHANGELOG.md) (en inglés)
