# KazeView v1.6.11 · 双图对比与桌面贴图管理

## 从 v1.6.3 升级

- **跨目录对比两张图。** 打开大图，点「更多 → 双图对比」。A、B 可分别从当前结果、全部已扫描图片或指定文件夹选图。支持搜索路径、锁定一侧、互换、拖动分隔线和同步缩放。设置里可切回文件名列表。
- **全屏连续看图。** 按 F11 切换全屏，可选适应屏幕、原始尺寸或填满屏幕。切图时可保留缩放和位置。修复了长路径挤压工具栏、填满模式拖动和方向键误切图的问题。
- **集中管理参考图。** 在「设置 → 桌面贴图 → 贴图管理」中预览、锁定、整理、隐藏或恢复最多 10 张贴图。整理时跳过隐藏项，锁定的贴图留在原位。
- **按需自动刷新。** 在「设置 → 浏览行为」开启，默认关闭。看图时推迟刷新，目录监听中断后自动重试。改进大目录分批扫描和 PDF 缩略图切换。
- **设置与隐私。** 设置分为四个标签页，关闭按钮固定在顶部。「导出可分享设置」只导出显示、浏览和快捷键偏好。普通备份和清单可能包含个人路径，请妥善保管。
- **保护配置。** 配置损坏时先备份原件。无法读取或备份时暂停写入。退出时保存失败或超时，可返回程序、重试或放弃更改。

**GIF 使用提示**　点击图片卡片上的「钉住」，或在大图中按默认快捷键 `T`，动态 GIF 会在桌面继续播放。「压缩副本」导出的 GIF 只有一帧。

## What's changed since v1.6.3

- **Compare across folders.** Open **More → Compare two images**. Browse each side independently, search paths, lock a reference, swap images, resize the panes or link zoom and pan. The classic filename list remains available.
- **Browse full screen.** Press F11 for fit, original size or fill mode. Keep zoom and position between images. This update fixes toolbar crowding, panning in fill mode and unintended navigation with arrow keys.
- **Manage desktop pins.** Preview, lock, arrange, hide or restore up to ten pins. Arranging skips hidden pins and leaves locked pins in place.
- **Refresh folders automatically.** Opt in under **Settings → Browsing behavior**. Refresh waits while you view images and retries after interruptions. Large folder scans and PDF thumbnail handling have also been improved.
- **Share preferences privately.** Settings now use four tabs with a persistent Close button. Share display, browsing and keyboard preferences without including your folders or searches. Keep personal backups and file lists private.
- **Recover settings.** Invalid files are backed up before defaults are used. If saving fails or times out on exit, go back, retry or exit without saving.

**GIF tip**　Click **Pin** on a thumbnail or press `T` in the viewer. Animated GIFs keep playing on the desktop. GIFs exported through compressed copy are single frames.

## Windows x64 · KazeView.exe

便携版未签名。退出旧版，备份「程序信息」中所示的配置文件，再替换程序。保留旧版程序与原配置以便回退。只需下载 KazeView.exe 即可运行。请勿直接分享运行后生成的 config.json。

This portable build is unsigned. Close the old version and back up the settings file shown in App Info before replacing the executable. Keep the old program and settings for rollback. Only KazeView.exe is needed to run the app. Keep your generated config.json private.

SHA-256 · KazeView.exe · 150824473 bytes

~~~text
e16e66637fd1fa88c96e34d419ba897c037b581fd7348b54a0fd53bc25f0f597
~~~

~~~powershell
Get-FileHash -Algorithm SHA256 .\KazeView.exe
~~~
