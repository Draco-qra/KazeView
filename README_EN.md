# KazeView

<p align="center">
  <img src="assets/brand.png" alt="KazeView Icon" width="96" height="96">
</p>

<p align="center">
  <strong>A local image and offline PDF folder viewer for Windows (v1.6.3)</strong><br>
  By <strong>Draco</strong> · Daylight & Nightfall Glass Themes · Pin to Desktop · Lossless PNG & Format Copy · zh-CN / EN / JA
</p>

<p align="center">
  <a href="./README.md">简体中文</a> · English · <a href="./USER_GUIDE_EN.md">English User Guide</a> · <a href="./独立版使用说明.md">中文使用说明</a>
</p>

---

## Screenshots

### Daylight Theme · Folder Tree & Thumbnail Grid
![KazeView Daylight Theme](docs/screenshots/daylight.png)

### Nightfall Theme · English UI & 📌 Pin to Desktop
![KazeView Nightfall Theme & Desktop Pin](docs/screenshots/nightfall-pin.png)

### Lightbox · Compressed Copy & Multi-Format Export
![KazeView Compressed Copy](docs/screenshots/compress-copy.png)

---

## Highlights

- **Dual Glass Themes & Tri-Lingual UI**: Glacial-mint **Daylight** and **Nightfall** themes, instant switching between **简体中文 / English / 日本語** without restarting, and 3 UI font sizes (Standard / Large / Extra Large).
- **Recursive Folder Tree & Smart Filtering**: Solo (**Only** / **Direct** via `Alt + Click`) with `Ctrl + Z` undo, multi-term & `-exclude` search, per-folder bookmarked view presets, and dual thumbnail quality modes (**Original Sharpness** / **Memory-Saving High-Res**).
- **Immersive Lightbox & 📌 Pin to Desktop**: Cursor-anchored wheel zoom, drag pan, double-click `100%` toggle, rotate/flip, slideshow, and one-click card image copy. By default, press **`T`** in the lightbox or click **Pin** on any card to float an image on top of your desktop (surface drag, wheel zoom, `Ctrl + Wheel` opacity, `B` background cycle, `F` mint border; pins survive folder switches).
- **Compressed Copy & Lossless PNG Optimization**: Export still JPEG, PNG, or WebP images as **WebP / PNG / JPG / static GIF** copies with live size comparison; PNG-to-PNG performs lossless IDAT recompression preserving pixels, alpha, and metadata chunks without overwriting originals.
- **Offline PDF & Security-First Isolation**: Bundled offline PDF.js viewer (no external CDN); local HTTP server binds strictly to `127.0.0.1` with session token, Host/Origin checks, strict CSP, Electron `sandbox: true`, and symlink traversal protection.

---

## Quick Start

### Portable Build
Download `KazeView.exe` from Releases (Windows x64 single-file portable executable, no Node.js required; settings are saved to `config.json` next to the app).

The portable build is unsigned, so Windows SmartScreen may show a prompt on first launch.

### Run from Source
Running from source requires Windows x64 and Node.js 24 or later.

```powershell
npm ci
npm test
npm start
```

Build the Windows x64 portable executable (`dist/release/KazeView.exe`):

```powershell
npx --no-install install-electron
npm run pack
```

---

## License and notices

- **Project source code** is licensed by Draco under the [MIT License](LICENSE).
- **Third-party components** retain their bundled licenses. [PDF.js](vendor/pdfjs/LICENSE) · [gifenc](vendor/gifenc/LICENSE.md)
- **Showcase screenshots** were provided by Draco. The Dafeiyu (DS-chan) artwork includes adaptations of the character design. The original character is by 上善无形 and the DeepSeek redesign is by ZipZipPipe. The character and its adaptations are under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), which allows sharing and adaptation with attribution for noncommercial purposes under the same license. Other artwork shown in the screenshots retains its respective rights. The project's MIT license applies to the source code. [ZipZipPipe's license statement](https://www.bilibili.com/opus/1247156596114456581) · [Character design credits](https://fisharchive.cc/page/)
