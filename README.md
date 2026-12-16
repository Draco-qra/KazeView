# KazeView · 风览

Windows x64 本地图片浏览与离线 PDF 预览工具，由 **Draco** 开发。当前源码版本 **v1.6.11**。

[English](README_EN.md) · [中文使用说明](独立版使用说明.md) · [English guide](USER_GUIDE_EN.md) · [更新日志](CHANGELOG.md)

![晨光主题下的目录树、筛选与图片网格](docs/screenshots/daylight.png)

## 开始使用

[下载 v1.6.11 便携版（Windows x64）](https://github.com/Draco-qra/KazeView/releases/download/v1.6.11/KazeView.exe)

在 [GitHub Releases](https://github.com/Draco-qra/KazeView/releases) 下载已发布的 Windows x64 便携版。请按下载版本核对校验值。本仓库的 [v1.6.11 更新说明](RELEASE_NOTES.md) 包含升级与回退步骤。

如果已有便携版，把 `KazeView.exe` 放在可写目录中运行，点击「选择文件夹」。程序递归扫描子目录。右侧显示勾选范围内的图片，默认不显示 PDF。便携版无需安装 Node.js，当前构建未签名。

- **找图**　按 `Ctrl+F` 搜索文件名或相对路径。空格分隔多个关键词，用 `-草稿` 排除匹配项。按住 `Alt` 点击目录勾选框只选本级，`Ctrl+Z` 恢复。
- **看图**　点击图片后用方向键切图，滚轮缩放，拖动平移。`Home` 居中，`0` 恢复适应窗口，`F11` 进入或退出全屏。
- **参考图**　点击卡片上的「钉住」，或在大图中按 `T`。**动态 GIF 钉到桌面后会继续播放**。通过贴图管理锁定、隐藏或整理最多 10 张贴图。主窗口切换目录后贴图仍可用。
- **文档与副本**　勾选「显示 PDF」后可离线翻页、缩放和输入密码。静态 JPEG、PNG、WebP 可另存压缩副本。PNG 无损优化只在文件变小时提供保存。

## 跨目录比图

在大图中打开「更多 → 双图对比」。锁定一侧作为参考，使用左右键切换另一侧。拖动分隔线调整宽度，双击恢复等宽。默认同步缩放与平移。

![双图对比：同步缩放与拖动已开启，两套服装均以 57% 显示](docs/screenshots/compare-outfits.png)

在 A 或 B 上方点击「选择图片」。两侧可以各自浏览当前结果、全部已扫描图片或某个目录的本级图片，包含主窗口未勾选的目录。仅有一个匹配结果时，B 侧可能显示筛选范围外的另一张图片。每页最多 36 张，按文件名或路径搜索，点缩略图确认。`Esc` 取消。设置中的「浏览行为」可以切回经典文件名列表。

## 配置与隐私

设置通常保存在程序旁的 `config.json`。目录不可写时可能改用用户数据目录，实际位置见「程序信息」。更换版本前请备份个人配置。

在「JSON 设置」中选择 **导出可分享设置**，只保存显示、浏览和快捷键偏好。接收方用「导入设置」读取，保留本机路径、收藏、目录勾选及搜索条件。普通配置备份和图片清单可能包含个人路径，建议仅自己保管。

<details>
<summary>查看夜幕主题贴图和压缩副本</summary>

![夜幕主题与桌面贴图](docs/screenshots/nightfall-pin.png)
![另存压缩副本](docs/screenshots/compress-copy.png)

</details>

## 从源码运行和打包

使用 Windows x64、Node.js 24 或更高版本及 npm。首次安装依赖和 Electron 运行时需要联网。

```powershell
npm ci
npx --no-install install-electron
npm test
npm start
```

双击 [Pack KazeView.cmd](Pack%20KazeView.cmd) 可自动安装缺失的依赖、打包并校验便携版。生成文件位于 `dist/local-builds/v<版本号>/KazeView.exe`。终端会打印 SHA-256。也可在项目根目录运行以下命令。

```powershell
npm run pack
node verify-release.cjs dist/release --package-only
Get-FileHash -Algorithm SHA256 .\dist\release\KazeView.exe
```

包体校验检查默认配置、打包内容及 Windows GUI 子系统。界面回归需要单独运行。可选的界面测试先用装有 reportlab 和 pypdf 的 Python 运行 `python qa-fixtures.py`，再逐个运行 `node_modules\.bin\electron.cmd electron-qa.cjs` 和 `node_modules\.bin\electron.cmd folder-tree-qa.cjs`。完整校验 `node verify-release.cjs dist/release` 还会检查目录树测试结果是否对应当前源码。

## 许可与素材

Draco 以 [MIT 许可证](LICENSE) 发布项目源码。[PDF.js](vendor/pdfjs/LICENSE) 和 [gifenc](vendor/gifenc/LICENSE.md) 沿用各自许可。

- **演示截图**由 Draco 提供。截图中的「大肥鱼（DS-chan）」相关画面包含对角色的演绎，角色原型由上善无形创作，DeepSeek 版由 ZipZipPipe 再设计。该角色及其演绎素材遵循 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans)，可按署名、非商业和相同方式共享条款使用。其余截图中的图像素材保留各自权利。项目的 MIT 许可证适用于源码。 [ZipZipPipe 的授权声明](https://www.bilibili.com/opus/1247156596114456581) · [角色来源](https://fisharchive.cc/page/)
