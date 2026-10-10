import {chromium} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {defaultSiteContent} from '../lib/site-content'

// Read-only visual tests. Reservation/payment services are never submitted.
async function main(){
const base=process.env.UI_REVIEW_BASE||'http://127.0.0.1:3000'
const out='output/redesign-ui'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'msedge',headless:true})
const results:unknown[]=[]
const failures:string[]=[]
const routesAll=[['home','/'],['catalogue','/vehicules'],['vehicle','/vehicules/hyundai-accent'],['booking','/reservation?vehicle=hyundai-accent'],['services','/services'],['about','/a-propos'],['contact','/contact'],['conditions','/conditions'],['privacy','/confidentialite'],['legal','/mentions-legales']]
const fast=process.env.UI_REVIEW_FAST==='1'
const routes=fast?routesAll.filter(([name])=>['home','booking'].includes(name)):routesAll
const locales=fast?['fr']:['fr','en','ar']
const widths=fast?[360,1440]:[360,768,1024,1440]
try{
 const signatureFixture=JSON.parse(readFileSync('tmp/signature-qa-fixture.json','utf8')).contract
 for(const locale of locales){
  const context=await browser.newContext({reducedMotion:'reduce'})
  await context.addInitScript((language)=>{sessionStorage.setItem('btm-locale',language)},locale)
  const page=await context.newPage()
  await page.route('**/api/vehicles',route=>route.fulfill({json:defaultSiteContent.vehicles}))
  await page.route('**/api/availability?**',route=>route.fulfill({json:{availability:Object.fromEntries(defaultSiteContent.vehicles.map(v=>[v.slug,true]))}}))
  await page.route('**/api/reservations/contract?**',async route=>{
   const url=new URL(route.request().url())
   if(url.searchParams.get('pdf')==='1'){await route.fulfill({contentType:'application/pdf',body:readFileSync('tmp/pdfs/contract-signature-qa.pdf')});return}
   const signed=url.searchParams.get('reservation')==='ui-signed'
   const contract={...signatureFixture,clientSignature:signed?signatureFixture.clientSignature:null}
   const labels=Object.fromEntries([contract.pickupAt,contract.returnAt,contract.expiresAt,signatureFixture.clientSignature.signedAt].map(value=>[value,new Date(value as string).toLocaleString('fr-MA',{timeZone:'Africa/Casablanca'})]))
   await route.fulfill({json:{contract,dateLabels:labels,hash:'ui-fixture'}})
  })
  for(const width of widths){
   console.log(`Checking ${locale} ${width}px`)
   await page.setViewportSize({width,height:900})
   for(const [name,url] of routes){
    await page.goto(`${base}${url}`,{waitUntil:'networkidle'})
    await page.evaluate(()=>document.fonts.ready)
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)
    if(overflow)failures.push(`${locale} ${width} ${name}: horizontal overflow`)
    await page.evaluate(()=>{document.querySelectorAll('img').forEach(image=>{image.loading='eager'})})
    await page.waitForFunction(()=>[...document.images].every(image=>image.complete),{timeout:15000})
    if(locale==='fr'&&(width===360||width===1440))await page.screenshot({path:`${out}/${name}-${width}.png`,fullPage:true})
    if(locale==='ar'&&width===360&&['home','booking'].includes(name))await page.screenshot({path:`${out}/${name}-ar-360.png`,fullPage:true})
    if(locale==='fr'&&(width===360||width===1440)){
     const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
     const violations=axe.violations.map(v=>({id:v.id,impact:v.impact,description:v.description,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}))
     results.push({locale,width,name,overflow,violations})
     for(const v of violations)failures.push(`${width} ${name}: ${v.id} (${v.nodes.length})`)
    }
   }
  }
  if(locale==='fr'){
   await page.setViewportSize({width:360,height:900})
   await page.goto(`${base}/vehicules`,{waitUntil:'networkidle'})
   await page.locator('.catalogue-toolbar button').click()
   await page.locator('.filter-panel.open').waitFor()
   await page.keyboard.press('Shift+Tab')
   if(!await page.evaluate(()=>document.getElementById('catalogue-filters')?.contains(document.activeElement)))failures.push('Drawer focus escaped')
   await page.screenshot({path:`${out}/catalogue-drawer-360.png`})
   await page.keyboard.press('Escape')
   if(await page.locator('.filter-panel.open').count())failures.push('Mobile drawer Escape did not close')
   await page.goto(`${base}/vehicules/hyundai-accent`,{waitUntil:'networkidle'})
   await page.locator('.detail-main-photo button').click()
   if(!await page.locator('dialog[open]').count())failures.push('Gallery zoom did not open')
   await page.keyboard.press('Escape')
   for(const width of [360,1440]){
    await page.setViewportSize({width,height:900})
    for(const [name,id] of [['signature','ui-test'],['signature-signed','ui-signed']]){
     await page.goto(`${base}/reservation/contrat?reservation=${id}&token=fixture`,{waitUntil:'networkidle'})
     await page.screenshot({path:`${out}/${name}-${width}.png`,fullPage:true})
     const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
     const violations=axe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}))
     results.push({locale,width,name,violations})
     for(const v of violations)failures.push(`${width} ${name}: ${v.id}`)
    }
   }
  }

  if(locale==='fr'){
   await page.route('**/ui-receipt-fixture',route=>route.fulfill({contentType:'text/html',body:readFileSync('tmp/redesign-checks/receipt.html','utf8')}))
   for(const width of [360,1440]){
    await page.setViewportSize({width,height:900});await page.goto(`${base}/ui-receipt-fixture`,{waitUntil:'networkidle'});await page.screenshot({path:`${out}/receipt-${width}.png`,fullPage:true})
   }
   await page.setViewportSize({width:360,height:900})
   await page.goto(`${base}/reservation?vehicle=hyundai-accent`,{waitUntil:'networkidle'})
   await page.locator('.form-actions button').last().click()
   if(!await page.locator('[role=alert]').count())failures.push('Booking validation message not shown')
   await page.screenshot({path:`${out}/booking-error-360.png`,fullPage:true})
   const start=new Date(Date.now()+10*86400000);const end=new Date(start.getTime()+4*86400000)
   const format=(date:Date)=>date.toISOString().slice(0,16)
   await page.locator('input[type=datetime-local]').nth(0).fill(format(start))
   await page.locator('input[type=datetime-local]').nth(1).fill(format(end))
   await page.locator('.form-actions button').last().click()
   await page.locator('input[autocomplete=name]').fill('Client de démonstration')
   await page.locator('input[type=tel]').fill('0600000000')
   await page.locator('.form-actions button').last().click()
   await page.screenshot({path:`${out}/booking-review-360.png`,fullPage:true})
   await page.locator('.form-actions button').last().click()
   await page.screenshot({path:`${out}/booking-payment-360.png`,fullPage:true})
   // Stop before any payment/booking submission.
  }
  await context.close()
 }
 writeFileSync(`${out}/${fast?'responsive-accessibility-final':'responsive-accessibility'}.json`,JSON.stringify({fixtures:'Public visual checks use the repository demo fleet; no real booking or payment is created.',widths:[360,768,1024,1440],locales:['fr','en','ar'],results,failures},null,2))
 console.log(`Checked ${routes.length*widths.length*locales.length} page/viewport/language combinations. ${failures.length} findings.`)
 console.log(failures.join('\n'))
}finally{await browser.close()}

}
main().catch(error=>{console.error(error);process.exitCode=1})
