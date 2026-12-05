'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { deflateSync, inflateSync } = require('node:zlib');
const { optimizePngLosslessly, crc32 } = require('./png-optimize.cjs');

test('PNG CRC 与标准校验值一致，支持分块计算', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
  assert.equal(crc32(Buffer.from('56789'), crc32(Buffer.from('1234'))), 0xcbf43926);
});

const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function chunk(type, data = Buffer.alloc(0)) {
  const result = Buffer.alloc(12 + data.length);
  result.writeUInt32BE(data.length);
  result.write(type, 4, 4, 'ascii');
  data.copy(result, 8);
  result.writeUInt32BE(crc32(result.subarray(4, -4)), result.length - 4);
  return result;
}

function image(raw, level, { split = false, before = [] } = {}) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(16);
  header.writeUInt32BE(raw.length / 65, 4);
  header[8] = 8;
  header[9] = 6;
  const idat = deflateSync(raw, { level });
  const images = split ? [idat.subarray(0, 16), idat.subarray(16)] : [idat];
  const description = chunk('tEXt', Buffer.from('Comment\0preserve the comment'));
  return Buffer.concat([signature, chunk('IHDR', header), description, ...before,
    ...images.map(part => chunk('IDAT', part)), chunk('IEND')]);
}

function parse(source) {
  const parts = [];
  for (let start = 8; start < source.length;) {
    const length = source.readUInt32BE(start), end = start + 12 + length;
    const type = source.toString('ascii', start + 4, start + 8);
    assert.equal(crc32(source.subarray(start + 4, end - 4)), source.readUInt32BE(end - 4));
    parts.push({ type, data: source.subarray(start + 8, end - 4) });
    start = end;
  }
  return parts;
}

test('PNG 优化保留同样的像素数据、透明信息和其他块，输出严格更小', async () => {
  const raw = Buffer.alloc(65 * 60);
  for (let y = 0; y < 60; y++) {
    raw[y * 65 + 1] = 191;
    raw[y * 65 + 4] = 129;
  }
  const original = image(raw, 0, { split: true });
  const result = await optimizePngLosslessly(original);
  assert.equal(result.status, 'smaller');
  assert.ok(result.bytes.length < original.length);
  const a = parse(original), b = parse(result.bytes);
  assert.deepEqual(b.filter(p => p.type !== 'IDAT'), a.filter(p => p.type !== 'IDAT'));
  assert.deepEqual(inflateSync(Buffer.concat(b.filter(p => p.type === 'IDAT').map(p => p.data))), raw);
});

test('PNG 没有更小的编码就保留原文件，动图单独提示', async () => {
  const raw = Buffer.alloc(65 * 10);
  const first = await optimizePngLosslessly(image(raw, 0));
  assert.deepEqual(await optimizePngLosslessly(first.bytes), { status: 'unchanged' });
  const animation = chunk('acTL', Buffer.alloc(8));
  assert.deepEqual(await optimizePngLosslessly(image(raw, 0, { before: [animation] })), { status: 'animated' });
});
