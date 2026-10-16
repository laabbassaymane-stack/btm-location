import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { validOrigin } from '../lib/admin-backend'

const previousVercel=process.env.VERCEL
const previousVercelUrl=process.env.VERCEL_URL
afterEach(()=>{
  if(previousVercel===undefined)delete process.env.VERCEL;else process.env.VERCEL=previousVercel
  if(previousVercelUrl===undefined)delete process.env.VERCEL_URL;else process.env.VERCEL_URL=previousVercelUrl
})

test('accepts the legitimate recette origin reconstructed from Vercel proxy headers',()=>{
  process.env.VERCEL='1'
  const request=new Request('http://127.0.0.1:3000/api/gestion/reservations',{method:'POST',headers:{
    origin:'https://btm-location-recette-nf1v4r0rp.vercel.app',
    host:'127.0.0.1:3000',
    'x-forwarded-host':'btm-location-recette-nf1v4r0rp.vercel.app',
    'x-forwarded-proto':'https',
  }})
  assert.equal(validOrigin(request),true)
})

test('rejects a foreign origin even when the request passed through Vercel',()=>{
  process.env.VERCEL='1'
  const request=new Request('http://127.0.0.1:3000/api/gestion/reservations',{method:'POST',headers:{
    origin:'https://foreign.example',
    host:'127.0.0.1:3000',
    'x-forwarded-host':'btm-location-recette-nf1v4r0rp.vercel.app',
    'x-forwarded-proto':'https',
  }})
  assert.equal(validOrigin(request),false)
})

test('does not trust a client-supplied forwarded host outside Vercel',()=>{
  delete process.env.VERCEL
  const request=new Request('https://btm.example/api/gestion/reservations',{method:'POST',headers:{
    origin:'https://foreign.example',
    host:'btm.example',
    'x-forwarded-host':'foreign.example',
    'x-forwarded-proto':'https',
  }})
  assert.equal(validOrigin(request),false)
})
