// Isolated visual QA of the real components. No connection to live data or write endpoint.
import {build} from 'esbuild'
import {createServer} from 'node:http'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {chromium} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const root=process.cwd(),out=resolve(root,'output/carbone');mkdirSync(out,{recursive:true})
const entry=`import React from 'react';import {createRoot} from 'react-dom/client';import {AdminShell} from './components/admin-shell';import {AdminDashboard} from './components/admin-views';import {OperationPrint} from './components/operation-print';createRoot(document.getElementById('root')).render(<div className="admin-root"><AdminShell>{location.pathname==='/print'?<OperationPrint id="qa-document"/>:<AdminDashboard/>}</AdminShell></div>);`
const bundle=await build({stdin:{contents:entry,resolveDir:root,loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'next-presentation-adapters',setup(b){
 b.onResolve({filter:/^next\/(link|image|navigation)$/},args=>({path:args.path,namespace:'next-ui'}))
 b.onLoad({filter:/.*/,namespace:'next-ui'},args=>({resolveDir:root,loader:'tsx',contents:args.path==='next/navigation'?`export function usePathname(){return '/gestion'};export function useRouter(){return {push:href=>location.assign(href),replace:href=>location.replace(href),refresh:()=>{}}}`:args.path==='next/link'?`export default function Link({href,children,...props}){return <a href={href} {...props}>{children}</a>}`:`export default function Image({priority,fill,unoptimized,...props}){return <img {...props}/>}`}))
}}]})
const css=readFileSync(resolve(root,'app/gestion/admin.css'),'utf8')+'\n'+readFileSync(resolve(root,'app/gestion/carbone.css'),'utf8')
const html=`<!doctype html><html lang="fr"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>BTM DRIVE — aperçu Carbone isolé</title><style>@font-face{font-family:Inter;src:url('/inter.woff2')}@font-face{font-family:Manrope;src:url('/manrope.woff2');font-weight:800}body{margin:0}html{--font-body:Inter;--font-display:Manrope}*{box-sizing:border-box}button{font:inherit}a{text-decoration:none;color:inherit}${css}</style></head><body><main id="main-content"><div id="root"></div></main><script src="/bundle.js"></script></body></html>`
let role='owner',mode='empty',writes=0
const fixture={id:'qa-reservation',reference:'TEST-CARBONE',clientName:'Client de test',clientPhone:'0600000000',vehicleName:'Volkswagen Golf',startAt:'2026-10-10T10:00:00Z',endAt:'2026-10-13T10:00:00Z',startLabel:'10/10/2026 11:00',endLabel:'13/10/2026 11:00',startDay:'2026-10-10',endDay:'2026-10-13',pickupLocation:'Agence',returnLocation:'Agence',status:'active',paymentStatus:'partial',totalDh:1470,paidDh:1000,notes:''}
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost')
 if(url.pathname==='/bundle.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle.outputFiles[0].text);return}
 const assets={'/btm-drive-logo.jpg':'public/btm-drive-logo.jpg','/inter.woff2':'node_modules/@fontsource/inter/files/inter-latin-400-normal.woff2','/manrope.woff2':'node_modules/@fontsource/manrope/files/manrope-latin-800-normal.woff2'}
 if(assets[url.pathname]){res.end(readFileSync(resolve(root,assets[url.pathname])));return}
 if(url.pathname.startsWith('/api/')){
  res.setHeader('Content-Type','application/json')
  if(req.method!=='GET'){writes++;res.statusCode=405;res.end(JSON.stringify({message:'Aperçu en lecture seule.'}));return}
  if(mode==='error'&&!url.pathname.endsWith('/session')){res.statusCode=503;res.end(JSON.stringify({message:'Chargement impossible.'}));return}
  const user={id:'qa-only',name:role==='owner'?'Propriétaire':'Réceptionniste',email:'qa@example.invalid',role:role==='cms'?'owner':role,source:role==='cms'?'cms':'backend'}
  const body=url.pathname.endsWith('/session')?{user}:url.pathname==='/api/gestion/data/reservations'?(mode==='populated'?[fixture]:[]):url.pathname==='/api/gestion/data/vehicles'?(mode==='populated'?[{id:'qa-vehicle'}]:[]):url.pathname==='/api/gestion/operations'?(url.searchParams.get('mode')==='catalog'?{vehicles:[],customers:[],reservations:[]}:url.searchParams.has('id')?{record:{id:'qa-document',kind:'expense',createdAt:'2026-10-10T12:00:00Z',updatedAt:'2026-10-10T12:00:00Z',revision:1,data:{title:'TEST CARBONE — impression isolée',date:'2026-10-10',amount:0,status:'Brouillon'},files:[]}}:{alerts:mode==='populated'?[{id:'qa-alert',severity:'warning',title:'Solde à encaisser',detail:'TEST-CARBONE · Client de test · Volkswagen Golf',href:'/gestion/paiements?reservation=qa-reservation',action:'Encaisser'}]:[]}):url.pathname==='/api/gestion/financial-notifications'?{items:[],counts:{total:0,verification:0,ownerDecision:0},pagination:{page:1,pageSize:50,total:0,totalPages:1}}:url.pathname==='/api/gestion/reservations'?{vehicles:[],customers:[],pickupLocations:[],rentalOptions:[],payment:{mode:'deposit',allowedModes:['deposit','full'],depositPercent:30}}:{}
  res.end(JSON.stringify(body));return
 }
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html)
})
await new Promise(r=>server.listen(process.argv.includes('--serve')?3116:0,'127.0.0.1',r))
const base=`http://127.0.0.1:${server.address().port}`
if(process.argv.includes('--serve')){console.log(`${base}/gestion — real components, empty isolated responses, no live data.`)}else{
 let browser
 const results=[]
 try{
  browser=await chromium.launch({channel:'msedge',headless:true})
  const context=await browser.newContext({reducedMotion:'reduce'}),page=await context.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const baseline=execFileSync('git',['show','ed08685:components/admin-shell.tsx'],{encoding:'utf8',cwd:root})
  const links=[...baseline.matchAll(/href:'([^']+)', label:'([^']+)'[^\n]+/g)].map(m=>({href:m[1],owner:m[0].includes('ownerOnly:true')}))
  for(const testRole of ['owner','receptionist','cms']){
   role=testRole;mode='empty';await page.setViewportSize({width:1440,height:1000});await page.goto(base+'/gestion');await page.locator('.cb-app').waitFor();await page.getByRole('heading',{name:/Bonjour/}).waitFor()
   const actual=await page.locator('.cb-sidebar nav a').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href')).sort())
   const expected=links.filter(l=>role==='cms'?l.href==='/gestion/contenu':role==='owner'||!l.owner).map(l=>l.href).sort();assert.deepEqual(actual,expected)
   await page.keyboard.press('Control+k');await page.getByRole('dialog',{name:'Rechercher une page'}).waitFor();const commands=await page.locator('.cb-command-results button').allTextContents();assert.equal(commands.length,expected.length);await page.keyboard.press('Escape');assert.equal(await page.locator('dialog[open]').count(),0)
   results.push({check:'existing menu / command palette parity',role:role,result:'PASS'})
  }
  role='owner';mode='empty';await page.goto(base+'/gestion');await page.getByText('Aucune réservation à afficher.').waitFor();await page.getByText('Aucune alerte pour ce filtre.').waitFor()
  for(const theme of ['dark','light']){
   if(theme==='light')await page.getByRole('button',{name:'Mode clair',exact:true}).click()
   for(const [width,height] of [[360,800],[390,844],[430,932],[768,1024],[1024,768],[1440,1000]]){
    await page.setViewportSize({width,height});await page.screenshot({path:resolve(out,`dashboard-${theme}-${width}.png`),fullPage:true})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`overflow ${theme} ${width}`)
    const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();assert.deepEqual(scan.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[],`accessibility ${theme} ${width}`)
    results.push({check:'responsive / WCAG AA',theme,width,height,result:'PASS'})
   }
  }
  await page.reload();assert.equal(await page.locator('.cb-app').getAttribute('data-carbone-theme'),'light')
  await page.getByRole('button',{name:'Mode clair',exact:true}).click();await page.getByRole('button',{name:'Réduire le menu',exact:true}).click();assert.equal(await page.locator('.cb-app').getAttribute('data-collapsed'),'true');await page.getByRole('button',{name:'Développer le menu',exact:true}).click()
  await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Plus',exact:true}).click();await page.getByRole('dialog',{name:'Gestion',exact:true}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.keyboard.press('Escape')
  await page.getByRole('button',{name:'Nouvelle réservation',exact:true}).filter({visible:true}).first().click();await page.getByRole('dialog',{name:'Créer une réservation',exact:true}).waitFor();await page.keyboard.press('Escape')
  mode='populated';await page.goto(base+'/gestion');await page.getByText('TEST-CARBONE',{exact:true}).filter({visible:true}).first().waitFor();assert.ok(await page.locator('.cb-stat').nth(2).textContent().then(t=>t.includes('470')))
  for(const width of [360,390,430,768,1024,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();assert.deepEqual(scan.violations.map(v=>v.id),[],`populated ${width}`)}
  await page.setViewportSize({width:390,height:844});const scroll=await page.locator('.cb-page').evaluate(el=>{el.scrollTop=200;return el.scrollTop});await page.clock.install();await page.clock.fastForward(60001);assert.equal(await page.locator('.cb-page').evaluate(el=>el.scrollTop),scroll)
  results.push({check:'populated layout / 60s refresh keeps scroll / derived balance',result:'PASS'})
  mode='error';await page.goto(base+'/gestion');await page.getByText('Chargement impossible.').first().waitFor();assert.ok(await page.locator('.cb-stat').nth(2).textContent().then(t=>t.includes('—')))
  mode='empty';await page.goto(base+'/print');await page.locator('.operation-document').waitFor();await page.emulateMedia({media:'print'});assert.equal(await page.locator('.cb-topbar').isVisible(),false);assert.equal(await page.locator('.cb-bottom-nav').isVisible(),false);assert.equal(await page.locator('.operation-document').evaluate(el=>getComputedStyle(el).color),'rgb(0, 0, 0)');await page.pdf({path:resolve(out,'print-qa.pdf'),format:'A4',printBackground:true});results.push({check:'real OperationPrint / white paper / black text / no navigation',result:'PASS'})
  assert.deepEqual(errors,[]);assert.equal(writes,0);results.push({check:'errors / no browser error / no writes',result:'PASS'})
  writeFileSync(resolve(out,'qa-results.json'),JSON.stringify(results,null,2));console.log(`PASS ${results.length} checks. Screenshots: ${out}`)
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
}
