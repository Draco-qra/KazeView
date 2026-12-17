# KazeView · 风览

**A local Windows viewer for people with folders full of reference images: recursively browse a folder, compare two images across directories, and press `T` to pin a reference on top of the desktop.**

By **Draco**, currently **v1.6.11**. Local and read-only, with no uploads; offline PDF preview and compressed image copies are included.

[简体中文](README.md) · [English guide](USER_GUIDE_EN.md) · [中文使用说明](独立版使用说明.md) · [Changes](CHANGELOG.md)

![Compare two outfits side by side at 57% zoom with linked zoom and pan](docs/screenshots/compare-outfits.png)

## Get started

[⬇️ Download v1.6.11 for Windows x64 (about 151 MB)](https://github.com/Draco-qra/KazeView/releases/download/v1.6.11/KazeView.exe) · [All releases and checksums](https://github.com/Draco-qra/KazeView/releases)

1. Put `KazeView.exe` in a writable folder and double-click it. No installation or Node.js is required.
2. Choose a folder, or drag one into the window. KazeView scans its subfolders recursively.
3. Select the folders to browse on the left and find images on the right. Enable **Show PDF** when needed; PDF preview is off by default.

> This portable build is unsigned, so Windows may show a SmartScreen prompt on first launch. Download only from this repository's Releases and verify the SHA-256 in the [v1.6.11 notes](RELEASE_NOTES.md), or build from source below.

### Who it is for

- Artists and designers whose reference images and assets live in nested folders;
- Anyone who wants a reference image floating above a drawing, writing, or design app;
- People who want image browsing to stay local instead of uploading assets to a cloud service.

For opening a single image now and then, the built-in Windows viewer is enough. KazeView is for finding, comparing, and working against a whole folder of material.

- **Find images.** Press Ctrl+F to search names or relative paths. Separate terms with spaces and use `-draft` to exclude matches. Alt+click a folder checkbox for its direct files. Ctrl+Z restores the previous selection.
- **Browse.** Open an image, use the arrow keys to navigate, scroll to zoom and drag to pan. Home recenters the image, 0 fits the window and F11 toggles full screen.
- **Pin references.** Click **Pin** on a thumbnail or press `T` in the viewer. **Animated GIFs keep playing on the desktop.** Manage up to ten pins, lock their positions, hide them or arrange them. Pins remain available when you switch folders.
- **Read and convert.** Enable PDFs for offline reading, zoom and password entry. Save compressed copies of static JPEG, PNG and WebP images. Lossless PNG optimization offers to save only when the result is smaller.

## Compare across folders

Choose **More → Compare two images**. Lock one side as a reference and use the arrow keys to browse the other. Drag the divider or double-click to reset it. Zoom and pan are linked by default.

Click **Choose image** above either pane to browse current results, all scanned images or a folder's direct images, including unchecked folders. When only one image matches, B may start outside the filter. Search names or paths, browse pages of 36 thumbnails and click to select. Esc cancels. Switch back to the classic filename list under **Settings → Browsing behavior**.

![Daylight theme with folder selection and search](docs/screenshots/daylight.png)

## Settings and privacy

Settings normally live in `config.json` next to the executable. If that folder is read-only the app may use your user data folder. Check App Info for the actual path. Back up your settings before upgrading.

Choose **Export shareable settings** in JSON settings to share only display, viewing and shortcut preferences. Importing these preferences keeps local paths, favorites, folder selections and search terms. Personal backups and file lists may contain local paths. Keep those files private.

<details>
<summary>Nightfall desktop pins and compressed copies</summary>

![Desktop pins in Nightfall](docs/screenshots/nightfall-pin.png)
![Save a compressed copy](docs/screenshots/compress-copy.png)

</details>

## FAQ

**Why is the portable build about 151 MB?** The Electron runtime and offline PDF engine account for most of it. That is a known trade-off for a portable, offline app.

**Why does SmartScreen appear?** The current build is unsigned. Verify the download source and SHA-256, and do not run same-named files from unknown sources.

**Are images uploaded?** No. KazeView reads local files only and binds its local service to `127.0.0.1`. Personal settings backups and file manifests may contain local paths, so keep them private.

**Is macOS or Linux supported?** Windows x64 is the officially supported platform for now. Open an issue if you need another platform so demand can be tracked.

**Found a bug or have an idea?** Please use [Issues](https://github.com/Draco-qra/KazeView/issues) and include the KazeView version, Windows version, steps to reproduce, and the feature you were using. Do not attach settings or manifests containing personal paths.

## Run or build from source

Use Windows x64, Node.js 24 or later and npm. The first installation downloads dependencies and the Electron runtime.

```powershell
npm ci
npx --no-install install-electron
npm test
npm start
```

Double-click [Pack KazeView.cmd](Pack%20KazeView.cmd) to install missing dependencies, build, verify and print the SHA-256 digest. The output is `dist/local-builds/v<version>/KazeView.exe`. For a command-line build use the following commands.

```powershell
npm run pack
node verify-release.cjs dist/release --package-only
Get-FileHash -Algorithm SHA256 .\dist\release\KazeView.exe
```

Package verification checks defaults, application files and the Windows GUI subsystem. For optional UI tests, run `python qa-fixtures.py` with reportlab and pypdf installed, then run `node_modules\.bin\electron.cmd electron-qa.cjs` and `node_modules\.bin\electron.cmd folder-tree-qa.cjs` separately. Running `node verify-release.cjs dist/release` also checks that the folder tree results match the current source.

## License and artwork

Project code by Draco is available under the [MIT License](LICENSE). [PDF.js](vendor/pdfjs/LICENSE) and [gifenc](vendor/gifenc/LICENSE.md) retain their respective licenses.

- **Showcase screenshots** were provided by Draco. The Dafeiyu (DS-chan) artwork includes adaptations of the character design. The original character is by 上善无形 and the DeepSeek redesign is by ZipZipPipe. The character and its adaptations are under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), which allows sharing and adaptation with attribution for noncommercial purposes under the same license. Other artwork shown in the screenshots retains its respective rights. The project's MIT license applies to the source code. [ZipZipPipe's license statement](https://www.bilibili.com/opus/1247156596114456581) · [Character design credits](https://fisharchive.cc/page/)
