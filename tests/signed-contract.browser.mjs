// Isolated UI fixtures only: no Supabase or real contract/customer data.
import { build } from 'esbuild'
import { chromium } from '@playwright/test'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const reservation='11111111-1111-4111-8111-111111111111'
const bundle=await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import{ContractLink}from'./components/contract-link';createRoot(document.getElementById('root')).render(<ContractLink reservation="${reservation}"/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',plugins:[{name:'presentation-fixtures',setup(b){
  b.onResolve({filter:/admin-shell$/},()=>({path:'shell',namespace:'fixture'}))
  b.onResolve({filter:/contract-preparation$/},()=>({path:'preparation',namespace:'fixture'}))
  b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({resolveDir:process.cwd(),loader:'tsx',contents:path==='shell'?`export function useAdmin(){return{user:{role:new URLSearchParams(location.search).get('role')||'receptionist'}}};export function AdminMessage({children}){return <p role="alert">{children}</p>}`:`export function ContractPreparation(){return <p>Préparation propriétaire</p>}`}))
}}]})
const css=['admin.css','carbone.css','carbone-screens.css'].map(f=>readFileSync(`app/gestion/${f}`,'utf8')).join('\n')
let mode='signed',reads=0,writes=0
const server=createServer((req,res)=>{
  if(req.url==='/bundle.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle.outputFiles[0].text);return}
  if(req.url.startsWith('/api/')){
    if(req.method!=='GET')writes++
    reads++;res.setHeader('Content-Type','application/json')
    if(mode==='error'){res.statusCode=403;res.end(JSON.stringify({message:'Accès réservé au personnel actif.'}));return}
    res.end(JSON.stringify({signedContract:mode==='signed'?{signedAt:'2026-10-11T10:00:00Z'}:null}));return
  }
  res.setHeader('Content-Type','text/html');res.end(`<!doctype html><html lang="fr"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;font-family:Arial} ${css}</style></head><body><main class="admin-root cb-page" id="root"></main><script src="/bundle.js"></script></body></html>`)
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const base=`http://127.0.0.1:${server.address().port}`
let browser
try{
  browser=await chromium.launch({channel:'msedge',headless:true})
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message))
  for(const width of [360,390,1440]){
    await page.setViewportSize({width,height:640});mode='signed';await page.goto(base)
    await page.getByRole('link',{name:'Télécharger le PDF signé'}).waitFor()
    assert.match(await page.getByRole('link',{name:'Consulter le contrat signé'}).getAttribute('href'),/pdf=1&preview=1$/)
    assert.equal(await page.getByRole('button',{name:'Afficher le lien de signature'}).count(),0)
    assert.equal(await page.getByText('Préparation propriétaire').count(),0)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  }
  mode='draft';await page.goto(base);await page.getByText('Aucun contrat signé disponible.',{exact:false}).waitFor()
  assert.equal(await page.getByRole('link').count(),0)
  mode='error';await page.goto(base);await page.getByRole('alert').waitFor();assert.equal(await page.getByRole('link').count(),0)
  const before=reads;await page.goto(base+'?role=owner');await page.getByText('Préparation propriétaire').waitFor()
  await page.getByRole('button',{name:'Afficher le lien de signature'}).waitFor();assert.equal(reads,before)
  assert.equal(writes,0);assert.deepEqual(errors,[])
  console.log('PASS: desktop/mobile signed contract controls; drafts, permission errors, preserved owner preparation; no writes.')
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
