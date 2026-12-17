# KazeView 1.6.11 user guide

By Draco · [简体中文](独立版使用说明.md) · [Back to README](README_EN.md)

## Quick start

1. Double-click `KazeView.exe`, then choose or drag in a folder of images.
2. Select folders in the sidebar and press Ctrl+F to search by name or path. Use `-term` to exclude matches.
3. Click an image to open it. To compare two images, choose **More → Compare two images**.
4. Press `T` to pin a reference image on the desktop while you work in another app.

Contents: [Open the app and a folder](#open-the-app-and-a-folder) · [Browse folders and thumbnails](#browse-folders-and-thumbnails) · [View a full-size image](#view-a-full-size-image) · [Pin to the desktop](#pin-to-the-desktop) · [Compress or convert a copy](#compress-or-convert-a-copy) · [Read PDFs](#read-pdfs) · [Automatic refresh](#automatic-refresh) · [Settings and backups](#settings-and-backups) · [FAQ](#faq)

## Open the app and a folder

1. Double-click **KazeView.exe** on Windows x64. The portable app extracts its runtime to a temporary folder during startup.
2. Select **Open Folder** or drag a folder from File Explorer into the window. You can also paste its path and press Enter or select **Load**.
3. Check the folders you want to browse in the sidebar, then click a thumbnail to open the full-size viewer. **Rescan** refreshes the files and tries to keep the current page and scroll position.

## Browse folders and thumbnails

| Action | How to use it |
| --- | --- |
| Expand or collapse folders | Use the arrow next to a folder or choose **Expand All** or **Collapse All** under the folder tools. |
| Select what to browse | Click a folder name or its checkbox. A partial check indicates a mixed selection. |
| Focus on one folder | Hover over a folder and click **Only** to include its subfolders. Click **Direct** or Alt-click the folder to include only files directly inside it. |
| Restore the previous selection | Click **Restore** on the folder row or in the sidebar, or press Ctrl+Z by default. Changing the selection by hand or switching root folders clears the restore state. |
| Search files | Press Ctrl+F or / to focus search. Separate terms with spaces and prefix exclusions with a minus sign, for example wallpaper -draft. |
| Find matching folders | Search by file name only or by name and path. **Matching folders only** hides folders with zero matches while a search is active. |
| Change thumbnail size | Use Ctrl+mouse wheel, Ctrl++ or Ctrl+-. Ctrl+0 restores the default. You can also use the thumbnail size slider. |
| Save a favorite folder | Click **Favorite**. Under **Bookmarks**, you can save the folder selection, sorting, thumbnail size and optionally the search. |

You can collapse the sidebar or drag its right edge to resize it. Hover over a card or focus it with Tab to reveal the Pin, Copy Image, Copy Path and Reveal actions. Reveal locates the file in File Explorer. Smaller cards use icon buttons with tooltips.

## View a full-size image

| Key or mouse action | What it does |
| --- | --- |
| **Left / Right arrow** | Show the **previous / next image** in the current filtered and sorted list. |
| Mouse wheel / + / - | Zoom in or out. The mouse wheel zooms toward the pointer. |
| Double-click the image | Toggle between Fit and 100% size. |
| Left-drag | Pan a zoomed image. |
| Home | Recenter while keeping zoom, rotation and flip. |
| 0 | Reset the view to Fit. |
| R | Rotate 90° clockwise. |
| Space | Start or stop the slideshow. It advances every three seconds. |
| T | Pin the current image to the desktop. |
| F11 | Enter or exit true full-screen viewing. |
| Esc | Leave full screen first; otherwise close the image viewer. |

The image viewer has a stable title row and single-row toolbar. Find background selection, Compress Copy, Copy Path and Reveal Folder in More. In full screen, hover near the top or bottom to reveal the controls; keyboard shortcuts remain available. Image copying uses the source file even in memory-saving thumbnail mode. Extra-large images are scaled proportionally to at most 8,192 pixels on the longest edge and 16 million pixels in total.

### Continuous viewing and comparison

- In More, enable Keep zoom and position to retain manual zoom and pan when navigating; it is off by default, and orientation is reset for each new image.
- More → Compare two images starts with your filtered images, excluding PDFs. If only one matches, B starts with another image from the scan.
- Click **Choose image** above A or B. Browse current results, all scanned images or a folder's direct images, including unchecked folders. Search by name or path, jump between pages of 36 images, then click a thumbnail. Esc cancels.
- Each side navigates its own selection and keeps that scope when swapped. The main folder selection stays unchanged. For the original controls, select **Filename list (classic)** under **Settings → Browsing behavior → Comparison picker**.
- Zoom and pan are synchronized by default; deselect Sync for independent viewing. Click a pane to make it active, use arrows to change its image, and Esc to return.
- Lock either image to keep it as a reference. Arrow keys change the other image. Swap moves each image with its view and lock. In the classic list, select a numbered range first if more than 100 images match. Previous and next cross ranges automatically.
- Full-screen display mode offers Fit screen, Original size and Fill screen (cropped without distortion). The mode affects full screen only.

Drag the divider to resize the comparison panes. Double-click it or choose Equal widths to reset. When focused, the divider accepts arrow keys and Home. F11 toggles full-screen comparison while keeping both selections, zoom and pan. Esc leaves full screen first.

In single-image full screen, move to either side to show navigation arrows. The filename and position appear briefly after navigation. The cursor and exit button hide after about 2.2 seconds of inactivity over the image and reappear on movement.

## Pin to the desktop

**Animated GIFs keep playing in the pin window.** Pin the original GIF to see the animation. The GIF option in **Save a compressed copy** creates a single frame.

Click **Pin** on a thumbnail or press T in the full-size viewer. Drag the image to move the pin while keeping its current size.

| Key or mouse action | What it does |
| --- | --- |
| Mouse wheel / + / - | Resize the pin. |
| Ctrl+mouse wheel | Adjust opacity from 25% to 100%. |
| B | Cycle transparent, checkerboard, dark and light backgrounds. |
| F | Toggle the border for the current pin. |
| Double-click the image / Esc | Close the pin. |

Hover over the pin to reveal its toolbar. You can toggle always-on-top, change opacity or close the window. Up to 10 pins can be open. Initial longest side is capped at 440 logical pixels; resized pin windows fit within approximately 90% of the current display work area in each dimension. Original files have no separate pin-specific size cap, subject to decoding and available memory. Pins stay open when you rescan or switch folders and close when you quit the app. Use **Settings → Desktop Pins → Show border on new pins** to set the default for new pins.

Use the pin manager in Settings → Desktop pins or the full-size viewer's More menu to hide, restore or close individual/all pins. Hiding retains the slot until the pin is closed.

The pin manager shows a thumbnail, filename and source folder for each pin. Hover over the name or folder to see the full path. A checkerboard shows transparency. If the preview fails, the file format appears instead. Keyboard focus stays on the corresponding action or moves to Close when the list becomes empty. Lock position prevents dragging. Arrange pins works per display, skips hidden pins and avoids locked pins. It may shrink visible unlocked windows to fit. If space is insufficient, the layout stays unchanged.

## Compress or convert a copy

1. Open a JPEG, still PNG or still WebP and choose **More → Compress Copy** in the full-size toolbar.
2. Choose a format and compare the original and output sizes. Select **Save Copy** to write a new file. Existing files are protected from overwriting.

| Format | When to use it |
| --- | --- |
| WebP | Smaller files with transparency. Quality options are 95, 90 and 82. |
| JPG | Photos and profile pictures. You can set the quality. Transparent regions are filled with white. |
| PNG | Transparent avatars, screenshots and icons. Saving PNG as PNG preserves pixels, transparency and PNG metadata. Saving is available when the result is smaller. |
| GIF | Sites that require GIF. The output is a single frame with up to 256 colors and fully transparent or opaque pixels. |

Format conversion keeps the original resolution. The resulting file may be larger and can still be saved for compatibility. Camera information and other metadata are typically removed during format conversion. Keep the original when working with animated images.

## Read PDFs

Enable **Show PDF** in the main toolbar and click a PDF card. The reader works offline.

- Press **Left / Right arrow** to move between pages, or Home / End to jump to the first or last page.
- Enter a page number to jump directly. Use + / - or Ctrl+mouse wheel to zoom, 0 to fit the window, and Esc to close.
- Enter a password if the PDF is encrypted. The app keeps it out of saved settings. Unreadable documents display an error message.

## Automatic refresh

In Settings → Browsing behavior, optionally enable Auto-refresh current folder (off by default). File changes are coalesced and the current folder rescanned without losing selection, filtering, or browsing position. Refresh waits until open dialogs are closed. After interruption, the watcher retries after delays of 3, 10 and 30 seconds, then rescans on recovery. Use manual refresh to try again after the last failure.

## Settings and backups

- **Settings → Display** controls language, interface text size, items per page, backgrounds, cropping, compact cards and thumbnail quality. The default is **Original quality**. Choose **Efficient for large images** when browsing many large files.
- **Settings → Keyboard shortcuts** lets you change or disable Pin, Recenter and Restore, or reset them. T, Home and Ctrl+Z are their defaults.
- **JSON Settings** imports or exports preferences and exports a manifest of the current filtered files. Importing settings with an empty root path keeps your currently open folder.
- The portable version normally writes config.json next to the executable. Keep it with the app if you move it or use JSON Settings to export a backup.
- At the bottom of the main view, select **App Info** to see the author, version, build date, executable path and settings file location.

### Share settings or restore a backup

- Use **JSON Settings → Export shareable settings** for display, viewing and keyboard preferences. Importing this file preserves local folders, favorites, search filters and automatic refresh.
- Use the regular settings export for a personal backup. It can include paths, saved views and search terms. It omits recent folders and window bounds. Keep backups and manifests private. For a complete transfer, close the app and copy `config.json` from the location in App Info.
- If the file is invalid, KazeView saves the original bytes beside it as `config.json.invalid-<id>.bak` before using defaults. Close the app, keep the backup, repair a copy and replace `config.json` with the repaired file. If reading or backing up fails, writes pause. Check permissions and restart.
- If saving fails or takes over four seconds on exit, choose **Go back** to keep working or export a backup, **Retry saving** after fixing the problem, or **Exit without saving** to leave. Previously saved changes remain on disk.

## FAQ

### Why does SmartScreen appear on first launch?

The current portable build is unsigned. Confirm that the file came from this repository's Releases and verify the SHA-256 in the release notes. Do not run same-named files from unknown sources.

### Why do I not see PDFs?

PDF preview is off by default. Enable **Show PDF**, then check that the selected folders and format filter include PDFs.

### Why do new images not appear immediately?

Automatic refresh is off by default. Select **Rescan**, or enable auto-refresh under **Settings → Browsing behavior**. Refresh is deferred while the viewer, PDF reader, comparison, or another dialog is open.

### Why can I not create another pin?

Up to 10 pins can exist at once. Hidden pins still use a slot; close an unused pin in the pin manager before creating another.

### Why is an exported GIF not animated?

GIFs created through **Compress Copy** contain a single frame. Pin or use the original GIF file when you need animation.

### Can I share my config file?

Do not share the generated `config.json` directly; it may contain personal paths, favorites, and searches. Use **JSON Settings → Export shareable settings** to share preferences.
