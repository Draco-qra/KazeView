# KazeView · 风览

<p align="center">
  <img src="assets/brand.png" alt="KazeView Icon" width="96" height="96">
</p>

<p align="center">
  <strong>Windows 本地图片与离线 PDF 文件夹预览工具（v1.6.3）</strong><br>
  作者 <strong>Draco</strong> · 「晨光 / 夜幕」双主题 · 桌面置顶贴图 · 多格式压缩副本与 PNG 无损优化 · 中 / 英 / 日三语
</p>

<p align="center">
  简体中文 · <a href="./README_EN.md">English</a> · <a href="./独立版使用说明.md">中文使用说明</a> · <a href="./USER_GUIDE_EN.md">English User Guide</a>
</p>

---

## 实机预览

### 「晨光」浅色主题 · 目录树与网格预览
![KazeView 晨光浅色主题](docs/screenshots/daylight.png)

### 「夜幕」深色主题 · 多语言界面与 📌 桌面置顶贴图
![KazeView 夜幕深色主题与桌面贴图](docs/screenshots/nightfall-pin.png)

### 大图沉浸预览 · 多格式「压缩副本」与悬浮贴图
![KazeView 压缩副本与格式转换](docs/screenshots/compress-copy.png)

---

## 核心特性

- **双主题与多语言**：内置「晨光」浅色与「夜幕」深色冰薄荷毛玻璃主题，支持 **简体中文 / English / 日本語** 无需重启实时切换，并提供标准 / 大 / 特大三档界面字号。
- **高效目录树与精准筛选**：递归扫描子文件夹，支持「仅看」「本级（`Alt + 点击`）」与 `Ctrl + Z` 撤销、多关键词与 `-词` 排除搜索、按目录记忆浏览设置、以及「原图清晰优先 / 高分辨率省内存」双画质缩略图。
- **大图预览与 📌 桌面置顶贴图**：支持鼠标中心滚轮缩放、拖拽、双击切 `100%`、旋转/翻转、幻灯片与卡片快捷复制图片；大图默认按 **`T`** 或点击卡片「钉住」可将图片置顶悬浮在桌面上（支持图面拖动、滚轮缩放、`Ctrl + 滚轮` 调透明度、`B` 切底色、`F` 切边框，主窗口切目录后贴图继续保留）。
- **多格式压缩副本与 PNG 无损优化**：对静态 JPEG、PNG、WebP 可一键另存 **WebP / PNG / JPG / 静态 GIF** 压缩副本并实时预览体积变化；PNG 转 PNG 时直接对原文件无损重压（保留像素、透明度与元数据块，仅更小才可另存），绝不覆盖原文件。
- **离线 PDF 与本机只读安全隔离**：内置离线 PDF.js 预览（支持翻页、缩放与密码解锁）；本地服务仅绑定 `127.0.0.1`，启用随机 Token、Host/Origin 校验、严苛 CSP、Electron 沙盒隔离与符号链接防护。

---

## 快速开始

### 直接运行便携版
前往 Releases 下载 `KazeView.exe`（Windows x64 免安装单文件，无需 Node.js；配置保存在程序旁的 `config.json`）。

便携版未进行代码签名，Windows 首次运行时可能显示 SmartScreen 提示。

### 从源码运行
源码运行需要 Windows x64 和 Node.js 24 或更高版本。

```powershell
npm ci
npm test
npm start
```

构建 Windows x64 便携单文件（输出至 `dist/release/KazeView.exe`）：

```powershell
npx --no-install install-electron
npm run pack
```

---

## 许可证与版权说明

- **项目源码**由 Draco 按 [MIT 许可证](LICENSE) 授权。
- **第三方组件**随包附带各自的许可。 [PDF.js](vendor/pdfjs/LICENSE) · [gifenc](vendor/gifenc/LICENSE.md)
- **演示截图**由 Draco 提供。截图中的「大肥鱼（DS-chan）」相关画面包含对角色的演绎，角色原型由上善无形创作，DeepSeek 版由 ZipZipPipe 再设计。该角色及其演绎素材遵循 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans)，可按署名、非商业和相同方式共享条款使用。其余截图中的图像素材保留各自权利。项目的 MIT 许可证适用于源码。 [ZipZipPipe 的授权声明](https://www.bilibili.com/opus/1247156596114456581) · [角色来源](https://fisharchive.cc/page/)
