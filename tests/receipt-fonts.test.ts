import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import fontkit from '@pdf-lib/fontkit'
import { PDFDocument } from 'pdf-lib'

test('receipt fonts include Latin letters, accents and payment figures', async () => {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  for (const weight of [400, 700]) {
    const bytes = await readFile(path.join(process.cwd(),
      `node_modules/@fontsource/noto-sans/files/noto-sans-latin-${weight}-normal.woff`))
    const font = await pdf.embedFont(bytes, { subset: true })
    const characters = new Set(font.getCharacterSet())
    for (const character of 'BTM-79090C6A34 Réservation Véhicule payé 5.520 DH') {
      assert.ok(characters.has(character.codePointAt(0)!), `Missing glyph: ${character}`)
    }
    pdf.addPage().drawText('Réservation BTM-79090C6A34 : 5.520 DH', { font })
  }
  assert.ok((await pdf.save()).length > 1000)
})
