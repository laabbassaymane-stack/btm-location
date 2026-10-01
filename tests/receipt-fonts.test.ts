import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import fontkit from '@pdf-lib/fontkit'
import { PDFDocument } from 'pdf-lib'
import { receiptTextRuns } from '../lib/receipt-text'
import { pdfFontBytes } from '../lib/pdf-font'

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

test('receipt fallback retains mixed Arabic/Latin and extended Latin names', async () => {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  const fonts = await Promise.all([
    '@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff',
    '@fontsource/noto-sans/files/noto-sans-latin-ext-700-normal.woff',
    '@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-700-normal.woff',
  ].map(async file => {
    const bytes = await readFile(path.join(process.cwd(), 'node_modules', file))
    return file.includes('arabic') ? pdf.embedFont(pdfFontBytes(bytes)) : pdf.embedFont(bytes, { subset: true })
  }))
  for (const name of ['عمر Omar', 'Łukasz']) {
    const runs = receiptTextRuns(name, fonts)
    assert.equal(runs.map(run => run.text).join(''), name)
    const page = pdf.addPage()
    let x = 50
    for (const run of runs) {
      for (const glyph of fontkit.create((await readFile(path.join(process.cwd(), 'node_modules',
        ['@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff',
         '@fontsource/noto-sans/files/noto-sans-latin-ext-700-normal.woff',
         '@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-700-normal.woff'][fonts.indexOf(run.font)]))) as any).layout(run.text).glyphs) {
        assert.notEqual(glyph.id, 0, 'No missing glyphs may be emitted')
      }
      page.drawText(run.text, { x, y: 700, size: 20, font: run.font })
      x += run.font.widthOfTextAtSize(run.text, 20)
    }
  }
  assert.throws(() => receiptTextRuns('🦄', fonts), /Unsupported character/)
  assert.ok((await pdf.save()).length > 1000)
})
