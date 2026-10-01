import { inflateSync } from 'node:zlib'

// PDF font streams require an SFNT program, not a WOFF webfont container.
// Preserve full shaping tables: Arabic ligatures can disappear when subsetted.
export function pdfFontBytes(woff: Buffer): Buffer {
  if (woff.readUInt32BE(0) !== 0x774f4646) throw new Error('Expected WOFF font')
  const count = woff.readUInt16BE(12)
  const result = Buffer.alloc(woff.readUInt32BE(16))
  woff.copy(result, 0, 4, 8)
  result.writeUInt16BE(count, 4)
  const power = 2 ** Math.floor(Math.log2(count))
  result.writeUInt16BE(power * 16, 6)
  result.writeUInt16BE(Math.log2(power), 8)
  result.writeUInt16BE(count * 16 - power * 16, 10)
  let offset = 12 + count * 16
  for (let i = 0; i < count; i++) {
    const source = 44 + i * 20
    const target = 12 + i * 16
    const start = woff.readUInt32BE(source + 4)
    const compressed = woff.readUInt32BE(source + 8)
    const length = woff.readUInt32BE(source + 12)
    const bytes = woff.subarray(start, start + compressed)
    const table = compressed < length ? inflateSync(bytes) : bytes
    if (table.length !== length) throw new Error('Invalid font table')
    woff.copy(result, target, source, source + 4)
    result.writeUInt32BE(woff.readUInt32BE(source + 16), target + 4)
    result.writeUInt32BE(offset, target + 8)
    result.writeUInt32BE(length, target + 12)
    table.copy(result, offset)
    offset += (length + 3) & ~3
  }
  return result
}
