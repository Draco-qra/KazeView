'use strict';
const zlib = require('node:zlib');
const { inflate, deflate, constants } = zlib;
const crcTable = typeof zlib.crc32 === 'function' ? null : (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();
const crc32 = typeof zlib.crc32 === 'function' ? zlib.crc32 : (buf, prev = 0) => {
  let c = (prev ^ 0xffffffff) >>> 0;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const { promisify } = require('node:util');

const unpack = promisify(inflate);
const pack = promisify(deflate);
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const maxFilteredBytes = 192 * 1024 * 1024;

async function optimizePngLosslessly(source) {
  if (!source.subarray(0, 8).equals(signature)) throw new Error('Invalid PNG signature');
  const idat = [];
  let start, end, hasEnd = false;
  for (let offset = 8; offset + 12 <= source.length;) {
    const length = source.readUInt32BE(offset);
    const type = source.toString('ascii', offset + 4, offset + 8);
    const next = offset + 12 + length;
    if (next > source.length) throw new Error('Invalid PNG chunk');
    if (type === 'acTL') return { status: 'animated' };
    if (type === 'dSIG') return { status: 'unchanged' };
    if (type === 'IDAT') {
      const chunk = source.subarray(offset + 4, next - 4);
      if (crc32(chunk) !== source.readUInt32BE(next - 4)) throw new Error('Invalid PNG checksum');
      if (end !== undefined && offset !== end) throw new Error('Invalid PNG data order');
      start ??= offset;
      end = next;
      idat.push(chunk.subarray(4));
    } else if (type === 'IEND') {
      hasEnd = length === 0;
      break;
    }
    offset = next;
  }
  if (!idat.length || !hasEnd) throw new Error('PNG image data is missing');
  const filtered = await unpack(Buffer.concat(idat), { maxOutputLength: maxFilteredBytes }).catch(error => {
    if (error.code === 'ERR_BUFFER_TOO_LARGE') return null;
    throw error;
  });
  if (!filtered) return { status: 'limit' };
  let compressed = await pack(filtered, { level: 9 });
  if (filtered.length < 32 * 1024 * 1024) {
    const alternative = await pack(filtered, { level: 9, strategy: constants.Z_FILTERED });
    if (alternative.length < compressed.length) compressed = alternative;
  }
  if (compressed.length + 12 >= end - start) return { status: 'unchanged' };

  // Keep every other chunk unchanged. The new IDAT still inflates to exactly the same scanlines.
  const header = Buffer.alloc(8);
  header.writeUInt32BE(compressed.length);
  header.write('IDAT', 4, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(compressed, crc32(header.subarray(4))));
  return { status: 'smaller', bytes: Buffer.concat([source.subarray(0, start), header, compressed, crc, source.subarray(end)]) };
}

module.exports = { optimizePngLosslessly, crc32 };
