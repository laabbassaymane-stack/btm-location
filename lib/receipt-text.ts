import type { PDFFont } from 'pdf-lib'

export type ReceiptTextRun = { text: string; font: PDFFont }

// Keep adjacent glyphs in the same font so Arabic shaping stays intact.
// Never silently encode an unsupported character as the .notdef glyph.
export function receiptTextRuns(text: string, fonts: readonly PDFFont[]): ReceiptTextRun[] {
  const coverage = fonts.map(font => new Set(font.getCharacterSet()))
  const runs: ReceiptTextRun[] = []
  for (const character of text.normalize('NFC')) {
    const index = coverage.findIndex(set => set.has(character.codePointAt(0)!))
    if (index < 0) throw new Error('Unsupported character in receipt text')
    const font = fonts[index]
    const last = runs.at(-1)
    if (last?.font === font) last.text += character
    else runs.push({ text: character, font })
  }
  return runs
}
