'use strict';
// Technical ICO conversion only: preserve the supplied artwork and its aspect ratio.
const { app, nativeImage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
app.whenReady().then(() => {
  const source = nativeImage.createFromPath(path.join(__dirname, 'assets', 'brand.png'));
  if (source.isEmpty()) throw new Error('无法读取用户提供的图标图片');
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const frames = sizes.map(size => {
    const original = source.getSize();
    const factor = size / Math.max(original.width, original.height);
    const width = Math.max(1, Math.round(original.width * factor));
    const height = Math.max(1, Math.round(original.height * factor));
    const scaled = source.resize({ width, height, quality: 'best' });
    const pixels = scaled.toBitmap();
    const square = Buffer.alloc(size * size * 4);
    const left = Math.floor((size - width) / 2), top = Math.floor((size - height) / 2);
    for (let row = 0; row < height; row++) pixels.copy(square, ((row + top) * size + left) * 4, row * width * 4, (row + 1) * width * 4);
    return { size, png: nativeImage.createFromBitmap(square, { width: size, height: size }).toPNG() };
  });
  const header = Buffer.alloc(6 + frames.length * 16);
  header.writeUInt16LE(1, 2); header.writeUInt16LE(frames.length, 4);
  let offset = header.length;
  frames.forEach(({ size, png }, i) => {
    const entry = 6 + i * 16;
    header[entry] = size === 256 ? 0 : size; header[entry + 1] = size === 256 ? 0 : size;
    header.writeUInt16LE(1, entry + 4); header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8); header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  fs.writeFileSync(path.join(__dirname, 'assets', 'icon.ico'), Buffer.concat([header, ...frames.map(x => x.png)]));
  console.log('已保留原图比例，生成 16–256 px Windows 图标。'); app.quit();
}).catch(e => { console.error(e); app.exit(1); });
