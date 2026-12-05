# KazeView 1.6.3 user guide

By Draco · [简体中文](独立版使用说明.md)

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
| Esc | Close the image viewer. |

The toolbar also offers counterclockwise rotation, horizontal flip, background selection, Copy Image and Copy Path. Image copying uses the source file even in memory-saving thumbnail mode. Extra-large images are scaled proportionally to at most 8,192 pixels on the longest edge and 16 million pixels in total.

## Pin to the desktop

Click **Pin** on a thumbnail or press T in the full-size viewer. Drag the image to move the pin while keeping its current size.

| Key or mouse action | What it does |
| --- | --- |
| Mouse wheel / + / - | Resize the pin. |
| Ctrl+mouse wheel | Adjust opacity from 25% to 100%. |
| B | Cycle transparent, checkerboard, dark and light backgrounds. |
| F | Toggle the border for the current pin. |
| Double-click the image / Esc | Close the pin. |

Hover over the pin to reveal its toolbar. You can toggle always-on-top, change opacity or close the window. Up to 10 pins can be open. Pins stay open when you rescan or switch folders and close when you quit the app. Use **Settings → Desktop Pins → Show border on new pins** to set the default for new pins.

## Compress or convert a copy

1. Open a JPEG, still PNG or still WebP and choose **Compress Copy** in the full-size toolbar.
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

## Settings and backups

- **Settings → Display** controls language, interface text size, items per page, backgrounds, cropping, compact cards and thumbnail quality. The default is **Original quality**. Choose **Efficient for large images** when browsing many large files.
- **Settings → Keyboard shortcuts** lets you change or disable Pin, Recenter and Restore, or reset them. T, Home and Ctrl+Z are their defaults.
- **JSON Settings** imports or exports preferences and exports a manifest of the current filtered files. Importing settings with an empty root path keeps your currently open folder.
- The portable version normally writes config.json next to the executable. Keep it with the app if you move it or use JSON Settings to export a backup.
- At the bottom of the main view, select **App Info** to see the author, version, build date, executable path and settings file location.

