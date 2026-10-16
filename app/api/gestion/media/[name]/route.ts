import { readFile } from 'node:fs/promises'
import path from 'node:path'

export async function GET(_request: Request, { params }: { params:Promise<{ name:string }> }) {
  const { name } = await params
  if (!/^[a-f0-9]{32}\.(jpg|png|webp)$/.test(name) || process.env.VERCEL) return new Response(null, { status:404 })
  try {
    const data = await readFile(path.join(process.env.CMS_DATA_DIR || path.join(process.cwd(), 'data'), 'uploads', name))
    const type = name.endsWith('.jpg') ? 'image/jpeg' : name.endsWith('.png') ? 'image/png' : 'image/webp'
    return new Response(data, { headers:{ 'Content-Type':type, 'Cache-Control':'public, max-age=31536000, immutable', 'X-Content-Type-Options':'nosniff' } })
  } catch { return new Response(null, { status:404 }) }
}
