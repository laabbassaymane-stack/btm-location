// Isolated visual QA of the real components. No connection to live data or write endpoint.
import {build} from 'esbuild'
import {createServer} from 'node:http'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {chromium} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {checkOnboarding} from './onboarding-checks.mjs'

const root=process.cwd(),out=resolve(root,'output/carbone');mkdirSync(out,{recursive:true})
const entry=`import OwnerGuidePage from './app/gestion/guide/page';import React from 'react';import {createRoot} from 'react-dom/client';import {AdminShell} from './components/admin-shell';import {AdminDashboard,AdminReservations,AdminPlanning,AdminVehicles,AdminClients,AdminTeam} from './components/admin-views';import {PaymentsView} from './components/admin-payments';import {AgencyAlerts,AgencyFinance} from './components/agency-dashboard';import {FinancialNotifications} from './components/financial-notifications';import {SiteEditor} from './components/site-editor';import {SignatureEditor} from './components/signature-editor';import {AdminHistory} from './components/admin-history';import {AdminArchiveExport,AdminArchiveShortcut} from './components/admin-archive-export';import {OperationsPage} from './components/operations-page';import {OperationPrint} from './components/operation-print';const pages={'/gestion/guide':<OwnerGuidePage/>,'/gestion':<AdminDashboard/>,'/gestion/reservations':<AdminReservations/>,'/gestion/paiements':<PaymentsView/>,'/gestion/planning':<AdminPlanning/>,'/gestion/alertes':<AgencyAlerts/>,'/gestion/notifications-financieres':<FinancialNotifications/>,'/gestion/vehicules':<AdminVehicles/>,'/gestion/clients':<AdminClients/>,'/gestion/equipe':<AdminTeam/>,'/gestion/contenu':<SiteEditor/>,'/gestion/signature':<SignatureEditor/>,'/gestion/historique':<AdminHistory/>,'/gestion/sauvegardes':<AdminArchiveExport/>,'/gestion/rentabilite':<><AgencyFinance/><AdminArchiveShortcut/></>,'/print':<OperationPrint id="qa-document"/>};const path=location.pathname;createRoot(document.getElementById('root')).render(<div className="admin-root"><AdminShell>{pages[path]??(path.startsWith('/gestion/operations/')?<OperationsPage kind={path.split('/').at(-1)}/>:<AdminDashboard/>)}</AdminShell></div>);`
const bundle=await build({stdin:{contents:entry,resolveDir:root,loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'next-presentation-adapters',setup(b){
 b.onResolve({filter:/^next\/(link|image|navigation)$/},args=>({path:args.path,namespace:'next-ui'}))
 b.onLoad({filter:/.*/,namespace:'next-ui'},args=>({resolveDir:root,loader:'tsx',contents:args.path==='next/navigation'?`export function usePathname(){return location.pathname};export function useRouter(){return {push:href=>location.assign(href),replace:href=>location.replace(href),refresh:()=>{}}}`:args.path==='next/link'?`export default function Link({href,children,...props}){return <a href={href} {...props}>{children}</a>}`:`export default function Image({priority,fill,unoptimized,...props}){return <img {...props}/>}`}))
}}]})
const defaults=await build({entryPoints:['lib/site-content.ts'],bundle:true,write:false,platform:'node',format:'esm'})
const {defaultSiteContent}=await import('data:text/javascript;base64,'+Buffer.from(defaults.outputFiles[0].text).toString('base64'))
const css=['admin.css','carbone.css','carbone-screens.css'].map(name=>readFileSync(resolve(root,'app/gestion',name),'utf8')).join('\n') + readFileSync(resolve(root,'components/admin-onboarding.css'),'utf8')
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
  const extras={'/api/gestion/data/clients':[],'/api/gestion/data/users':[],'/api/gestion/payments':[],'/api/gestion/payment-adjustments':[],'/api/gestion/content':{content:defaultSiteContent,revision:1},'/api/gestion/content/history':[],'/api/gestion/history':{items:[],actors:[],nextCursor:null},'/api/gestion/signature':{signature:null,history:[]},'/api/gestion/contracts':{items:[]},'/api/gestion/franchise-assurance':{requiredDh:0,receivedDh:0,heldDh:0,pendingDh:0,returnedDh:0,deductedDh:0,reservedDh:0,status:'Montant à configurer',bookingStatus:'active',entries:[],deductions:[],audit:[]}}
  if(url.pathname in extras){res.end(JSON.stringify(extras[url.pathname]));return}
  if(url.pathname==='/api/gestion/operations'&&url.searchParams.get('mode')==='finance'){res.end(JSON.stringify({rows:[]}));return}
  if(url.pathname==='/api/gestion/operations'&&url.searchParams.has('kind')){res.end(JSON.stringify({items:[]}));return}
  if(url.pathname==='/api/gestion/operations'&&url.searchParams.get('mode')==='invoiceSettings'){res.end(JSON.stringify({data:{},revision:1}));return}
  const body=url.pathname.endsWith('/session')?{user}:url.pathname==='/api/gestion/data/reservations'?(mode==='populated'?[fixture]:[]):url.pathname==='/api/gestion/data/vehicles'?(mode==='populated'?[{id:'qa-vehicle'}]:[]):url.pathname==='/api/gestion/operations'?(url.searchParams.get('mode')==='catalog'?{vehicles:[],customers:[],reservations:mode==='populated'?[{id:fixture.id,booking_reference:fixture.reference,customerName:fixture.clientName,vehicleName:fixture.vehicleName,registration:'TEST'}]:[]}:url.searchParams.has('id')?{record:{id:'qa-document',kind:'expense',createdAt:'2026-10-10T12:00:00Z',updatedAt:'2026-10-10T12:00:00Z',revision:1,data:{title:'TEST CARBONE — impression isolée',date:'2026-10-10',amount:0,status:'Brouillon'},files:[]}}:{alerts:mode==='populated'?[{id:'qa-alert',severity:'warning',title:'Solde à encaisser',detail:'TEST-CARBONE · Client de test · Volkswagen Golf',href:'/gestion/paiements?reservation=qa-reservation',action:'Encaisser'}]:[]}):url.pathname==='/api/gestion/financial-notifications'?{items:[],counts:{total:0,verification:0,ownerDecision:0},pagination:{page:1,pageSize:50,total:0,totalPages:1}}:url.pathname==='/api/gestion/reservations'?{vehicles:[],customers:[],pickupLocations:[],rentalOptions:[],payment:{mode:'deposit',allowedModes:['deposit','full'],depositPercent:30}}:{}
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
  if(process.argv.includes('--onboarding')) {
   await checkOnboarding({browser,base,setRole:value=>{role=value},out,resolve})
   assert.equal(writes,0,'Tutorial must not write agency data')
   await browser.close();server.close();process.exit(0)
  }
  // Existing workflow checks do not exercise first-visit help.
  await context.addInitScript(()=>{const original=Storage.prototype.getItem;Storage.prototype.getItem=function(key){return key.startsWith('btm:first-steps:')?'seen':original.call(this,key)}})
  const baseline=execFileSync('git',['show','ed08685:components/admin-shell.tsx'],{encoding:'utf8',cwd:root})
  const links=[...baseline.matchAll(/href:'([^']+)', label:'([^']+)'[^\n]+/g)].map(m=>({href:m[1],owner:m[0].includes('ownerOnly:true')}))
  links.push({href:'/gestion/guide',owner:true})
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
    const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();assert.deepEqual(scan.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})),[],`accessibility ${theme} ${width}`)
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
  if(process.argv.includes('--screens')){
   const routes=['reservations','paiements','planning','alertes','notifications-financieres','vehicules','clients','operations/inspection','operations/maintenance','operations/incident','operations/document','operations/partner','operations/expense','operations/invoice','operations/extraPayment','contenu','signature','equipe','historique','rentabilite','sauvegardes']
   await page.emulateMedia({media:'screen'});mode='empty';role='owner'
   for(const route of routes.filter(route=>!process.argv.includes('--focus')||['reservations','paiements','planning','alertes','notifications-financieres'].includes(route))){
    await page.setViewportSize({width:1440,height:1000});await page.goto(base+'/gestion/'+route);await page.locator('.cb-app').waitFor();await page.waitForTimeout(250)
    for(const theme of ['dark','light']){
     const actual=await page.locator('.cb-app').getAttribute('data-carbone-theme');if(actual!==theme)await page.getByRole('button',{name:'Mode clair',exact:true}).click()
     for(const [width,height] of [[360,800],[390,844],[430,932],[768,1024],[1024,768],[1440,1000]]){
      await page.setViewportSize({width,height});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`${route} ${theme} ${width}`)
      const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();assert.deepEqual(scan.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})),[],`${route} ${theme} ${width}`)
      if(width===390||width===1440)await page.screenshot({path:resolve(out,`${route.replaceAll('/','-')}-${theme}-${width}.png`),fullPage:true})
     }
    }
    assert.deepEqual(errors,[],route);results.push({check:'screen / empty / responsive / both themes / WCAG AA',route,result:'PASS'});console.log(`SCREEN ${route} PASS`)
   }
   role='receptionist'
   for(const route of routes.filter(route=>!process.argv.includes('--focus')||['reservations','paiements','planning','alertes','notifications-financieres'].includes(route))){await page.goto(base+'/gestion/'+route);await page.locator('.cb-app').waitFor();await page.waitForTimeout(100);for(const width of [360,390,430,768,1024,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`receptionist ${route} ${width}`)}assert.deepEqual(errors,[],route);results.push({check:'receptionist / empty or existing denial / responsive',route,result:'PASS'})}
   role='owner';mode='populated';await page.goto(base+'/gestion/reservations');await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Statut',exact:true}).click();await page.getByRole('dialog',{name:'Statut',exact:true}).waitFor();await page.getByRole('combobox',{name:'Statut',exact:true}).selectOption('active');await page.getByRole('dialog',{name:'Statut',exact:true}).getByRole('button',{name:'Fermer',exact:true}).last().click();await page.screenshot({path:resolve(out,'reservations-test-mobile.png'),fullPage:true});await page.getByRole('button',{name:'Ouvrir',exact:true}).first().click();await page.getByRole('region',{name:'Dossier TEST-CARBONE',exact:true}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.equal(await page.getByRole('link',{name:'WhatsApp',exact:true}).getAttribute('href'),'https://wa.me/212600000000');await page.screenshot({path:resolve(out,'reservation-dossier-test-mobile.png'),fullPage:true});results.push({check:'reservation / populated / mobile filter / open real dossier / contact shortcut',result:'PASS'})
  }
  for(const archiveRole of ['owner','receptionist']){role=archiveRole;mode='populated';for(const width of [390,1440]){await page.setViewportSize({width,height:900});await page.goto(base+'/gestion/operations/extraPayment');if(archiveRole==='owner')await page.locator('.cb-operation-workspace').waitFor();else await page.getByText('Accès réservé au propriétaire.',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Ajouter un dossier',exact:true}).count(),0,'Return-fee archive must not offer manual creation');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)}results.push({check:'return-fee archive / no manual creation / desktop and mobile',role:archiveRole,result:'PASS'})}
  for(const guideRole of ['owner','receptionist']){role=guideRole;mode='empty';await page.goto(base+'/gestion/guide');await page.getByRole('heading',{name:'Guide du propriétaire',exact:true}).waitFor();const link=page.getByRole('link',{name:'Guide du propriétaire - Télécharger le PDF',exact:true});assert.equal(await link.count(),guideRole==='owner'?1:0);if(guideRole==='owner')assert.equal(await link.getAttribute('href'),'/api/gestion/guide');else await page.getByText('Accès réservé au propriétaire.',{exact:true}).waitFor();for(const width of [390,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)}results.push({check:'owner guide / role access / download link / desktop and mobile',role:guideRole,result:'PASS'})}
  if(process.argv.includes('--inspection')){role='owner';mode='populated';await page.goto(base+'/gestion/operations/inspection');await page.getByRole('button',{name:'Ajouter un dossier',exact:true}).click();await page.locator('.cb-inspection-section').first().waitFor();assert.equal(await page.locator('.cb-inspection-sections label').count(),15);for(const [width,height] of [[360,800],[390,844],[430,932],[768,1024],[1024,768],[1440,1000]]){await page.setViewportSize({width,height});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();assert.deepEqual(scan.violations.map(v=>v.id),[],`inspection form ${width}`);if(width===390||width===1440)await page.screenshot({path:resolve(out,`inspection-form-${width}.png`),fullPage:true})}results.push({check:'inspection / collapsible sections / all 15 fields / responsive / WCAG AA',result:'PASS'})}
  if(process.argv.includes('--dossier')){
   role='owner';mode='populated'
   for(const width of [360,390,430,768,1024,1440]){
    await page.setViewportSize({width,height:844});await page.goto(base+'/gestion/reservations')
    const fab=page.locator('.cb-fab')
    assert.equal(await fab.isVisible(),width<1024)
    await page.getByRole('button',{name:'Ouvrir',exact:true}).first().click()
    const dossier=page.getByRole('region',{name:'Dossier TEST-CARBONE',exact:true})
    await dossier.waitFor();assert.equal(await fab.isVisible(),false)
    assert.equal(await dossier.locator('.cb-reservation-top').evaluate(el=>getComputedStyle(el).position),width<1024?'static':'sticky')
    await page.locator('.cb-page').evaluate(el=>{el.scrollTop=el.scrollHeight})
    for(const label of ['Statut de la réservation','Note interne']){
     const field=dossier.getByLabel(label)
     await field.scrollIntoViewIfNeeded()
     assert.equal(await field.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return hit===el||el.contains(hit)}),true,`${label} must be uncovered at ${width}px`)
    }
    await dossier.getByLabel('Statut de la réservation').selectOption('requested')
    await dossier.getByLabel('Note interne').fill('Local layout test - do not save')
    const save=dossier.getByRole('button',{name:'Enregistrer les modifications',exact:true})
    await save.scrollIntoViewIfNeeded();assert.equal(await save.evaluate(el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('button')===el}),true,`Save must be uncovered at ${width}px`)
    if(width===390||width===1440)await page.screenshot({path:resolve(out,`dossier-bottom-${width}.png`),fullPage:false})
    await dossier.getByRole('button',{name:'Fermer',exact:true}).click()
    assert.equal(await dossier.count(),0);assert.equal(await fab.isVisible(),width<1024)
    results.push({check:'dossier bottom / status and notes usable / save uncovered / FAB restored on close',width,result:'PASS'})
   }
  }
  mode='error';await page.goto(base+'/gestion');await page.getByText('Chargement impossible.').first().waitFor();assert.ok(await page.locator('.cb-stat').nth(2).textContent().then(t=>t.includes('—')))
  mode='empty';await page.goto(base+'/print');await page.locator('.operation-document').waitFor();await page.emulateMedia({media:'print'});assert.equal(await page.locator('.cb-topbar').isVisible(),false);assert.equal(await page.locator('.cb-bottom-nav').isVisible(),false);assert.equal(await page.locator('.operation-document').evaluate(el=>getComputedStyle(el).color),'rgb(0, 0, 0)');await page.pdf({path:resolve(out,'print-qa.pdf'),format:'A4',printBackground:true});results.push({check:'real OperationPrint / white paper / black text / no navigation',result:'PASS'})
  assert.deepEqual(errors,[]);assert.equal(writes,0);results.push({check:'errors / no browser error / no writes',result:'PASS'})
  writeFileSync(resolve(out,'qa-results.json'),JSON.stringify(results,null,2));console.log(`PASS ${results.length} checks. Screenshots: ${out}`)
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
}
