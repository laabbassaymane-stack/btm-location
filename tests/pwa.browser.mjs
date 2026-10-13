// Production routes with isolated, GET-only server data and fully mocked writes.
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync,writeFileSync,openSync,closeSync} from 'node:fs'
import {resolve} from 'node:path'
import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import {chromium,expect} from '@playwright/test'

const fixture=JSON.parse(readFileSync('tmp/document-fixtures.json','utf8'))
const {dictionary,vehicles,ids,token,hash,contract,dateLabels,contractConsent,bookings,payments}=fixture
const base='http://127.0.0.1:3126',out=resolve('output/pwa'),pdf=readFileSync('tmp/document-fixture.pdf'),backendWrites=[],results=[]
mkdirSync(out,{recursive:true})
const backend=createServer((req,res)=>{
 if(req.method!=='GET'){backendWrites.push(req.method);res.writeHead(405);res.end('{}');return}
 const url=new URL(req.url,'http://127.0.0.1:54329');res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','private, no-store')
 if(url.pathname==='/rest/v1/reservations'){
  const id=url.searchParams.get('id')?.replace(/^eq\./,'')
  const matching=url.searchParams.get('public_token')==='eq.'+token?bookings.filter(row=>row.id===id):[]
  res.end(JSON.stringify(matching));return
 }
 if(url.pathname==='/rest/v1/payments'){
  const id=url.searchParams.get('reservation_id')?.replace(/^eq\./,'')
  res.end(JSON.stringify(id===ids.noPayment?[]:id===ids.refunded?payments.map(item=>({...item,amount:900})):payments));return
 }
 if(url.pathname==='/rest/v1/vehicles'){res.end('[]');return}
 res.writeHead(404);res.end('{}')
})
await new Promise((resolve,reject)=>{backend.once('error',reject);backend.listen(54329,'127.0.0.1',resolve)})
const log=openSync('tmp/pwa-server.log','w'),server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p','3126'],{stdio:['ignore',log,log],windowsHide:true,env:{...process.env,DATABASE_URL:'',CMS_DATA_DIR:resolve('tmp/document-local'),NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54329',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'document-fixture',SUPABASE_SECRET_KEY:'document-fixture',VERCEL:''}})
const originalWorker=readFileSync('public/sw.js','utf8')
const originalIcon=readFileSync('public/pwa/icon-192.png'),replacementIcon=readFileSync('public/pwa/icon-512.png')
let browser
try {
 await expect.poll(async()=>{try{return (await fetch(base+'/manifest.webmanifest')).status}catch{return 0}},{timeout:30000}).toBe(200)
 const sw=await fetch(base+'/sw.js',{redirect:'manual'});assert.equal(sw.status,200);assert.match(sw.headers.get('content-type'),/javascript/);assert.equal(sw.headers.get('location'),null)
 const manifest=await (await fetch(base+'/manifest.webmanifest')).json();assert.equal(manifest.start_url,'/');assert.equal(manifest.id,'/');assert.equal(manifest.orientation,undefined)
 browser=await chromium.launch({channel:'msedge',headless:true})
 for(const locale of ['fr','en','ar'])for(const width of [360,1440]) {
  const context=await browser.newContext({viewport:{width,height:900},timezoneId:'Africa/Casablanca'}),page=await context.newPage(),posts=[]
  await context.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url())
   if(!['GET','HEAD'].includes(req.method())){posts.push(url.pathname);return route.fulfill({status:409,json:{message:'QA mocked write'}})}
   if(url.origin!==base)return route.abort()
   if(url.pathname==='/api/vehicles')return route.fulfill({json:vehicles})
   if(url.pathname==='/api/reservations/contract')return route.fulfill({headers:{'Cache-Control':'private, no-store'},json:{contract,hash,dateLabels}})
   return route.continue()
  })
  await page.goto(base,{waitUntil:'networkidle'});console.log('home',locale,width)
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href','/manifest.webmanifest')
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href','/pwa/apple-touch-icon.png')
  await page.locator('#client-language').selectOption(locale)
  await expect(page.locator('html')).toHaveAttribute('lang',locale)
  assert.equal(await page.locator('.client-install-help button').count(),0)
  await page.evaluate(()=>{const event=new Event('beforeinstallprompt');event.prompt=async()=>{};event.userChoice=Promise.resolve({outcome:'dismissed'});window.dispatchEvent(event)})
  await expect(page.locator('.client-install-help button')).toHaveText(dictionary[locale].clientInstall)
  await expect.poll(()=>page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();return r?.active?.state??'none'}),{timeout:15000}).toBe('activated')
  await page.reload({waitUntil:'networkidle'})
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true)
  await page.evaluate(async()=>{await fetch('/pwa/icon-192.png');await fetch('/fleet/tucson.jpeg')})
  await expect.poll(()=>page.evaluate(async()=>{const c=await caches.open('btm-client-v2');return (await c.keys()).length})).toBe(2)
  await page.evaluate(async()=>{for(const path of ['/api/vehicles','/gestion','/agency','/reservation/contrat?token=qa-secret','/reservation/recu?reservation=qa-secret','/pwa/icon-512.png?token=qa-secret','/_next/image?url=/fleet/tucson.jpeg'])await fetch(path).catch(()=>{})})
  const cacheUrls=await page.evaluate(async()=>{const c=await caches.open('btm-client-v2');return (await c.keys()).map(r=>r.url)})
  assert.equal(cacheUrls.length,2);assert.equal(cacheUrls.some(url=>/token|reservation|api|gestion|agency/.test(url)),false)
  writeFileSync('public/pwa/icon-192.png',replacementIcon)
  assert.equal(await page.evaluate(async()=> (await (await fetch('/pwa/icon-192.png')).arrayBuffer()).byteLength),replacementIcon.length)
  await expect.poll(()=>page.evaluate(async()=> (await (await (await caches.open('btm-client-v2')).match('/pwa/icon-192.png')).arrayBuffer()).byteLength)).toBe(replacementIcon.length)
  writeFileSync('public/pwa/icon-192.png',originalIcon)
  await context.setOffline(true);await expect(page.locator('.client-network-notice')).toHaveText(dictionary[locale].clientOffline)
  assert.equal(await page.evaluate(async()=> (await (await fetch('/pwa/icon-192.png')).arrayBuffer()).byteLength),replacementIcon.length)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  const notice=await page.locator('.client-network-notice').boundingBox(),header=await page.locator('.client-header').boundingBox();assert.ok(notice.y>=header.y+header.height,'network message below header')
  await page.screenshot({path:resolve(out,`offline-${locale}-${width}.png`),fullPage:false})
  await context.setOffline(false);await expect(page.locator('.client-network-notice')).toHaveCount(0)
  await page.goto(base+'/reservation',{waitUntil:'networkidle'});await page.locator('#client-language').selectOption(locale)
  await page.evaluate(()=>{const e=new Event('beforeinstallprompt');e.prompt=async()=>{};e.userChoice=Promise.resolve({outcome:'dismissed'});window.dispatchEvent(e)})
  assert.equal(await page.locator('.client-install-help').count(),0)
  const input=page.locator('input').first();await input.fill('2030-05-01T10:00');const before=await input.inputValue()
  let navigations=0;page.on('framenavigated',frame=>{if(frame===page.mainFrame())navigations++})
  writeFileSync('public/sw.js',originalWorker+'\n// QA update '+locale+'-'+width+'\n')
  await page.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update()})
  await expect.poll(()=>page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting)).toBe(true)
  writeFileSync('public/sw.js',originalWorker)
  await context.setOffline(true);await expect(page.locator('.client-network-notice')).toHaveText(dictionary[locale].clientOffline)
  await page.evaluate(()=>fetch('/api/qa-pwa-mocked-write',{method:'POST',body:'{}'}).catch(()=>{}))
  const postCount=posts.length;await context.setOffline(false);await page.waitForTimeout(600)
  assert.equal(posts.length,postCount);assert.equal(await input.inputValue(),before);assert.equal(navigations,0)
  await page.screenshot({path:resolve(out,`wizard-${locale}-${width}.png`),fullPage:true})
  for(const path of ['/reservation/contrat?reservation='+ids.contract+'&token='+token,'/reservation/recu?reservation='+ids.receipt+'&token='+token]) {
   await page.goto(base+path,{waitUntil:'networkidle'});await page.locator('#client-language').selectOption(locale)
   await page.evaluate(()=>window.dispatchEvent(new Event('beforeinstallprompt')))
   assert.equal(await page.locator('.client-install-help').count(),0)
   await page.screenshot({path:resolve(out,`${path.includes('/contrat')?'contract':'receipt'}-${locale}-${width}.png`),fullPage:true})
  }
  assert.equal(await page.evaluate(async()=>{for(const name of await caches.keys())for(const req of await (await caches.open(name)).keys())if(/token|reservation|api|gestion|agency/.test(req.url))return true;return false}),false)
  await page.addInitScript(()=>Object.defineProperty(navigator,'userAgent',{get:()=> 'iPhone Safari'}))
  await page.goto(base,{waitUntil:'networkidle'});await page.locator('#client-language').selectOption(locale)
  await expect(page.locator('.client-install-help summary')).toHaveText(dictionary[locale].clientInstallIos)
  assert.equal(await page.locator('.client-install-help button').count(),0)
  await page.locator('.client-install-help summary').click();await expect(page.locator('.client-install-help p')).toHaveText(dictionary[locale].clientInstallIosHelp)
  await page.screenshot({path:resolve(out,`ios-help-${locale}-${width}.png`),fullPage:true})
  results.push({locale,width,manifest:true,workerMime:true,cacheUrls,installHidden:true,inputRetained:true,noReplay:true,imageRenewed:true,offlineImageFallback:true})
  await context.close()
 }
 assert.deepEqual(backendWrites,[])
 writeFileSync(resolve(out,'results.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results))
} finally {writeFileSync('public/pwa/icon-192.png',originalIcon);writeFileSync('public/sw.js',originalWorker);await browser?.close();server.kill();backend.close();closeSync(log)}
