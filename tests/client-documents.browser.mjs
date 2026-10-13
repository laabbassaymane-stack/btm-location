// Production routes with isolated, GET-only server data and fully mocked writes.
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync,writeFileSync,openSync,closeSync} from 'node:fs'
import {resolve} from 'node:path'
import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import {chromium,expect} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
const fixture=JSON.parse(readFileSync('tmp/document-fixtures.json','utf8'))
const {dictionary,vehicles,ids,token,hash,contract,dateLabels,contractConsent,bookings,payments}=fixture
const base='http://127.0.0.1:3122',out=resolve('output/client-documents'),pdf=readFileSync('tmp/document-fixture.pdf'),backendWrites=[],results=[]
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
const log=openSync('tmp/document-server.log','w'),server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p','3122'],{stdio:['ignore',log,log],windowsHide:true,env:{...process.env,DATABASE_URL:'',CMS_DATA_DIR:resolve('tmp/document-local'),NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54329',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'document-fixture',SUPABASE_SECRET_KEY:'document-fixture',VERCEL:''}})
let browser
try{
 await expect.poll(async()=>{try{return (await fetch(base+'/reservation/contrat')).status}catch{return 0}},{timeout:30000}).toBe(200)
 browser=await chromium.launch({channel:'msedge',headless:true,args:['--js-flags=--max-old-space-size=128 --max-semi-space-size=4']})
 for(const locale of ['fr','en','ar'])for(const width of [360,1440]){
  const copy=dictionary[locale],context=await browser.newContext({viewport:{width,height:900},timezoneId:'Africa/Casablanca',reducedMotion:'reduce'}),page=await context.newPage(),errors=[],posts=[],unexpectedWrites=[],externalReferrers=[]
  let mode='draft',rejectSign=true
  page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(()=>{
   window.__qaCaches=[]
   const original=window.fetch
   window.fetch=(input,init)=>{
    if(String(input).includes('/api/reservations/contract')){
     if(init?.method==='POST'&&window.__qaRejectNonError)return Promise.reject(null)
     if(!init?.method)window.__qaCaches.push(init?.cache)
    }
    return original(input,init)
   }
  })
  await context.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url())
   if(!['GET','HEAD'].includes(request.method())){
    if(request.method()==='POST'&&url.pathname==='/api/reservations/contract'){
     assert.equal(url.searchParams.get('reservation'),ids.contract);assert.equal(url.searchParams.get('token'),token)
     const payload=request.postDataJSON();posts.push(payload)
     if(rejectSign)return route.fulfill({status:409,json:{message:'QA_SIGNATURE_REFUSED'}})
     return route.fulfill({headers:{'Cache-Control':'private, no-store'},json:{contract:{...contract,clientSignature:{name:payload.name,image:payload.image,signedAt:'2026-10-12T09:00:00Z',consent:contractConsent,documentHash:hash}},dateLabels}})
    }
    unexpectedWrites.push(request.method()+' '+url.pathname);return route.fulfill({status:405,json:{message:'QA blocked write'}})
   }
   if(url.origin!==base&&!['data:','blob:'].includes(url.protocol)){
    externalReferrers.push(request.headers()['referer']??'');return route.abort()
   }
   if(url.pathname==='/api/vehicles')return route.fulfill({json:vehicles})
   if(url.pathname==='/api/reservations/contract'){
    if(mode==='invalid')return route.fulfill({status:404,json:{message:'QA_INTERNAL_DIFFERENT_MESSAGE'}})
    if(url.searchParams.get('pdf')==='1')return route.fulfill({body:pdf,contentType:'application/pdf',headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}})
    const value=mode==='incomplete'?{...contract,details:{}}:mode==='signed'?{...contract,clientSignature:{name:'QA Renter',image:contract.agencySignature.image,signedAt:'2026-10-12T09:00:00Z',consent:contractConsent,documentHash:hash}}:contract
    return route.fulfill({headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'},json:{contract:value,hash,dateLabels}})
   }
   if(url.pathname==='/api/reservations/receipt')return route.fulfill({body:pdf,contentType:'application/pdf',headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','Content-Disposition':'attachment; filename="QA-receipt.pdf"'}})
   return route.continue()
  })
  async function language(){await expect.poll(async()=>{await page.locator('#client-language').selectOption(locale);return page.evaluate(()=>document.documentElement.lang+'/'+document.documentElement.dir)},{timeout:15000}).toBe(locale+'/'+(locale==='ar'?'rtl':'ltr'))}
  async function clean(){assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'overflow');const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();assert.deepEqual(scan.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[])}
  async function capture(name){await page.evaluate(()=>window.scrollTo(0,0));await clean();await page.screenshot({path:resolve(out,`${name}-${locale}-${width}.png`),fullPage:true})}
  async function privacy(){
   await expect(page.locator('meta[name="referrer"]')).toHaveAttribute('content','no-referrer')
   const storage=await page.evaluate(()=>JSON.stringify({session:Object.fromEntries(Object.entries(sessionStorage)),local:Object.fromEntries(Object.entries(localStorage))}));assert.equal(storage.includes(token),false);assert.equal(storage.includes('QA Renter'),false)
   assert.equal(await page.locator('.client-header,.site-footer,.client-tab-bar').evaluateAll(nodes=>nodes.some(node=>node.textContent.includes('qa-private-document-token')||[...node.querySelectorAll('a')].some(a=>(a.getAttribute('href')??'').includes('qa-private-document-token')))),false)
   assert.equal(await page.locator('a[href^="https://"],a[href^="http://"],a[href^="mailto:"],a[href^="tel:"]').evaluateAll(nodes=>nodes.some(a=>(a.getAttribute('href')??'').includes('qa-private-document-token'))),false)
   assert.equal(externalReferrers.some(value=>value.includes(token)),false)
  }
  const contractPath='/reservation/contrat?reservation='+ids.contract+'&token='+token
  const response=await page.goto(base+contractPath,{waitUntil:'networkidle'});assert.match(response.headers()['cache-control'],/no-store/);await language();await expect(page.locator('.client-contract h1')).toHaveText(copy.docTitle)
  await expect(page.locator('.document-key-summary')).toContainText('QA Vehicle');await expect(page.locator('.document-key-summary')).toContainText('QA Renter');await expect(page.locator('.document-excess')).toContainText('4500 DH');await expect(page.locator('.document-excess')).not.toContainText('9999');for(const key of [contract.pickupAt,contract.returnAt])await expect(page.locator('.document-key-summary')).toContainText(dateLabels[key])
  assert.equal(await page.locator('iframe').count(),0)
  await expect(page.locator('.document-primary-pdf')).toHaveText(copy.docContractFull);if(width===360){const rect=await page.locator('.document-primary-pdf').boundingBox();assert.ok(rect.y>=0&&rect.y+rect.height<830,'main PDF action visible in initial mobile viewport')}await expect(page.locator('.document-primary-pdf')).toHaveAttribute('referrerpolicy','no-referrer')
  assert.equal(new URL(await page.locator('.document-primary-pdf').getAttribute('href'),base).searchParams.get('draft'),'1')
  for(const summary of await page.locator('.document-terms details summary').all())await summary.click()
  assert.equal(await page.locator('.document-terms-text').evaluateAll(nodes=>nodes.map(node=>node.textContent).join('')),contract.terms)
  await capture('contract-read');await privacy();assert.equal(posts.length,0)
  await page.locator('.document-pdf-preview summary').click();await expect(page.locator('iframe')).toHaveCount(1);await expect(page.locator('iframe')).toHaveAttribute('referrerpolicy','no-referrer');if(width===360)assert.equal(await page.locator('iframe').evaluate(node=>getComputedStyle(node).pointerEvents),'none');await capture('contract-preview');await page.locator('.document-pdf-preview summary').click()
  await page.getByRole('button',{name:copy.docContinueConsent,exact:true}).click();await expect(page.locator('.document-stage')).toBeFocused();await expect(page.locator('.document-consenting .document-consent span')).toHaveText(contractConsent);await capture('contract-consent')
  await page.getByRole('button',{name:copy.docContinueSign,exact:true}).click();await expect(page.locator('.client-tab-bar')).toBeHidden();await expect(page.locator('.document-exit')).toHaveAttribute('href','/vehicules');await expect(page.getByRole('button',{name:copy.docValidate,exact:true})).toBeDisabled()
  const canvas=page.locator('.document-signature-canvas'),confirm=page.locator('.document-signing input[type=checkbox]'),sign=page.getByRole('button',{name:copy.docValidate,exact:true})
  const historyLength=await page.evaluate(()=>history.length)
  await confirm.check();await expect(sign).toBeDisabled()
  async function draw(){await canvas.scrollIntoViewIfNeeded();const rect=await canvas.boundingBox();await page.mouse.move(rect.x+rect.width*.2,rect.y+rect.height*.3);await page.mouse.down();await page.mouse.move(rect.x+rect.width*.45,rect.y+rect.height*.55,{steps:6});await page.mouse.move(rect.x+rect.width*.75,rect.y+rect.height*.3,{steps:6});await page.mouse.up()}
  await draw();await expect(confirm).not.toBeChecked();await expect(sign).toBeDisabled();await confirm.check();await expect(sign).toBeEnabled()
  await page.getByRole('button',{name:copy.docUndo,exact:true}).click();await expect(confirm).not.toBeChecked();await confirm.check();await expect(sign).toBeDisabled();await draw();await confirm.check();await page.getByRole('button',{name:copy.docClear,exact:true}).click();await expect(confirm).not.toBeChecked();await confirm.check();await expect(sign).toBeDisabled()
  await draw();await confirm.check();await page.locator('#contract-signer-name').fill('');await confirm.check();await expect(sign).toBeDisabled();await page.locator('#contract-signer-name').fill('QA Renter');await expect(confirm).not.toBeChecked();await confirm.check();await expect(sign).toBeEnabled()
  // Changing language and returning to reading cannot erase the mounted canvas.
  const imageBefore=await canvas.evaluate(node=>node.toDataURL('image/png'))
  await page.getByRole('button',{name:copy.docReview,exact:true}).filter({visible:true}).click();if(width===360)await expect(page.locator('.client-tab-bar')).toBeVisible();await page.getByRole('button',{name:copy.docContinueConsent,exact:true}).click();await page.getByRole('button',{name:copy.docContinueSign,exact:true}).click();assert.equal(await canvas.evaluate(node=>node.toDataURL('image/png')),imageBefore);await expect(sign).toBeEnabled()
  assert.equal(await page.evaluate(()=>history.length),historyLength)
  if(width===360)assert.ok((await canvas.boundingBox()).height>=260)
  for(const button of [sign,page.getByRole('button',{name:copy.docUndo,exact:true}),page.getByRole('button',{name:copy.docClear,exact:true})])assert.ok((await button.boundingBox()).height>=48)
  await capture('contract-sign');await privacy();assert.equal(posts.length,0);assert.deepEqual(await page.evaluate(()=>window.__qaCaches),['no-store'])
  await sign.click();await expect(page.locator('.form-error')).toHaveText('QA_SIGNATURE_REFUSED');await expect(sign).toBeEnabled();assert.equal(posts.length,1)
  await page.evaluate(()=>{window.__qaRejectNonError=true});await sign.click();await expect(page.locator('.form-error')).toHaveText(copy.docSignFailure);await page.evaluate(()=>{window.__qaRejectNonError=false});await capture('contract-sign-error');assert.equal(posts.length,1)
  rejectSign=false;await sign.click();await expect(page.locator('.document-signed>h2')).toHaveText(copy.docSigned);assert.equal(posts.length,2)
  assert.deepEqual(posts[1],{id:contract.id,hash,name:'QA Renter',image:imageBefore,consent:true});assert.deepEqual(posts[0],posts[1]);assert.equal(await page.locator('.document-terms-text').evaluateAll(nodes=>nodes.map(node=>node.textContent).join('')),contract.terms);await expect(page.locator('.document-signed')).toContainText(dateLabels['2026-10-12T09:00:00Z']);if(width===360)await expect(page.locator('.client-tab-bar')).toBeVisible();await capture('contract-signed');await privacy()
  // Existing signed response displays signed state; incomplete details stay blocked.
  mode='signed';await page.goto(base+contractPath,{waitUntil:'networkidle'});await language();await expect(page.locator('.document-signed>h2')).toHaveText(copy.docSigned);assert.equal(await page.locator('canvas').count(),0);assert.equal(new URL(await page.locator('.document-primary-pdf').getAttribute('href'),base).searchParams.has('draft'),false);assert.equal(posts.length,2)
  mode='incomplete';await page.goto(base+contractPath,{waitUntil:'networkidle'});await language();await page.getByRole('button',{name:copy.docContinueConsent,exact:true}).click();await page.getByRole('button',{name:copy.docContinueSign,exact:true}).click();await draw();await confirm.check();await expect(sign).toBeDisabled();await expect(page.locator('.document-signing .form-error')).toContainText(copy.docMissingFields)
  mode='invalid';await page.goto(base+contractPath,{waitUntil:'networkidle'});await language();await expect(page.locator('.document-unavailable h1')).toHaveText(copy.docUnavailableTitle);await expect(page.locator('.document-unavailable')).not.toContainText('QA_INTERNAL_DIFFERENT_MESSAGE');await capture('contract-invalid');await privacy()
  mode='draft'
  const receiptPath='/reservation/recu?reservation='+ids.receipt+'&token='+token
  const receiptResponse=await page.goto(base+receiptPath,{waitUntil:'networkidle'});assert.match(receiptResponse.headers()['cache-control'],/no-store/);await language();await expect(page.locator('.client-receipt h1')).toHaveText(copy.receiptTitle)
  const field=key=>page.locator('[data-receipt-field="'+key+'"] dd')
  await expect(field('receiptInitialPaid')).toHaveText('900 DH');await expect(field('receiptNetPaid')).toHaveText('700 DH');await expect(field('receiptRentalTotal')).toHaveText('1.200 DH');await expect(field('receiptBalance')).toHaveText('500 DH');await expect(field('receiptPeriod')).toHaveText('20 février 2026 à 10:30 → 27 février 2026 à 10:30')
  await expect(page.getByRole('link',{name:copy.receiptContract,exact:true})).toHaveAttribute('href','/reservation/contrat?reservation='+ids.receipt+'&token='+token);await expect(page.getByRole('link',{name:copy.receiptDownload,exact:true})).toHaveAttribute('download','');await capture('receipt');await privacy()
  const downloadPromise=page.waitForEvent('download');await page.getByRole('link',{name:copy.receiptDownload,exact:true}).click();const download=await downloadPromise;assert.equal(download.suggestedFilename(),'BTM-justificatif-QA-RECEIPT-0042.pdf');await download.cancel()
  await page.goto(base+'/reservation/recu?reservation='+ids.refunded+'&token='+token,{waitUntil:'networkidle'});await language();await expect(page.locator('.client-receipt header>strong')).toHaveText(copy.receiptRefunded);await expect(field('receiptNetPaid')).toHaveText('0 DH');await expect(field('receiptBalance')).toHaveText('1.200 DH');await capture('receipt-refunded')
  let genericText
  for(const badPath of ['/reservation/recu','/reservation/recu?reservation='+ids.invalid+'&token='+token,'/reservation/recu?reservation='+ids.receipt+'&token=invalid-token','/reservation/recu?reservation='+ids.noPayment+'&token='+token]){
   await page.goto(base+badPath,{waitUntil:'networkidle'});await language();await expect(page.locator('.document-unavailable h1')).toHaveText(copy.docUnavailableTitle);const text=await page.locator('.document-unavailable').innerText();if(genericText)assert.equal(text,genericText);else genericText=text;assert.equal(await page.locator('.client-receipt,.receipt-print').count(),0)
  }
  await capture('receipt-invalid');await privacy()
  assert.deepEqual(errors,[]);assert.deepEqual(unexpectedWrites,[])
  results.push({locale,width,status:'passed',mockedSignaturePosts:2,captures:10,canonicalTermsAndConsentUnchanged:true,hashAndSignatureImageUnchanged:true,receiptAmountsAndCasablancaDatesUnchanged:true,tokenAbsentFromStorageShellAndExternalLinks:true,noUnexpectedWrites:true,axe:'no A/AA violations detected'})
  console.log('Passed '+locale+' '+width+'px');await context.close()
 }
 assert.deepEqual(backendWrites,[]);writeFileSync(resolve(out,'results.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2))
}finally{await browser?.close();server.kill();backend.close();closeSync(log)}
