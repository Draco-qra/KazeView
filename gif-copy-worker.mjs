import { GIFEncoder, quantize, applyPalette } from '/vendor/gifenc/gifenc.esm.js';

self.onmessage = ({ data: { pixels, width, height } }) => {
  try {
    const rgba = new Uint8Array(pixels);
    let hasTransparency = false;
    for (let alpha = 3; alpha < rgba.length; alpha += 4) {
      if (rgba[alpha] < 128) {
        hasTransparency = true;
        rgba[alpha - 3] = rgba[alpha - 2] = rgba[alpha - 1] = 0;
      }
    }
    const palette = quantize(rgba, hasTransparency ? 255 : 256);
    const colors = applyPalette(rgba, palette);
    const transparentIndex = palette.length;
    if (hasTransparency) {
      palette.push([0, 0, 0]);
      for (let i = 0; i < colors.length; i++) {
        if (rgba[i * 4 + 3] < 128) colors[i] = transparentIndex;
      }
    }
    const gif = GIFEncoder();
    gif.writeFrame(colors, width, height, { palette, transparent: hasTransparency, transparentIndex });
    gif.finish();
    const bytes = gif.bytes();
    self.postMessage({ bytes }, [bytes.buffer]);
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
