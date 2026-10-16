// Run fixtures, a local build, then: node tests/booking-wizard.browser.mjs
// All browser writes are fulfilled locally. The backend below is GET-only.
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync,writeFileSync,openSync,closeSync} from 'node:fs'
import {resolve} from 'node:path'
import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import {chromium,expect} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
const fixture=JSON.parse(readFileSync('tmp/wizard-fixtures.json','utf8'))
const {dictionary,vehicle,vehicles,rows,trip,content,scenarioMoney,scenarioExpected,excessMoney}=fixture
const base='http://127.0.0.1:3120',out=resolve('output/booking-wizard'),results=[]
mkdirSync(out,{recursive:true})
const backend=createServer((req,res)=>{
 if(req.method!=='GET'){res.writeHead(405);res.end('{}');return}
 const url=new URL(req.url,'http://127.0.0.1:54329')
 if(url.pathname!=='/rest/v1/vehicles'){res.writeHead(404);res.end('{}');return}
 const slug=url.searchParams.get('slug')?.replace(/^eq\./,'')
 res.setHeader('Content-Type','application/json');res.end(JSON.stringify(slug?rows.filter(row=>row.slug===slug):rows))
})
await new Promise((resolve,reject)=>{backend.once('error',reject);backend.listen(54329,'127.0.0.1',resolve)})
const log=openSync('tmp/wizard-server.log','w')
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p','3120'],{stdio:['ignore',log,log],windowsHide:true,env:{...process.env,DATABASE_URL:'',CMS_DATA_DIR:resolve('tmp/wizard-local'),NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54329',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'wizard-fixture',SUPABASE_SECRET_KEY:'wizard-fixture',VERCEL:''}})
let browser
try{
 await expect.poll(async()=>{try{return (await fetch(base+'/reservation')).status}catch{return 0}},{timeout:30000}).toBe(200)
 browser=await chromium.launch({channel:'msedge',headless:true})
 const cases=['fr','en','ar'].flatMap(locale=>[360,1440].map(width=>[locale,width,'Africa/Casablanca'])).concat([['en',360,'America/New_York'],['ar',360,'Asia/Tokyo']])
 for(const [locale,width,zone] of cases){
  const copy=dictionary[locale],context=await browser.newContext({viewport:{width,height:900},timezoneId:zone,reducedMotion:'reduce'}),page=await context.newPage(),errors=[],posts=[],unexpectedWrites=[],availabilityRequests=[]
  await page.clock.setFixedTime(new Date('2026-04-01T00:00:00Z'))
  let availability='available',refuse=true,whatsappUrl=''
  await page.addInitScript(()=>{Object.defineProperty(window.visualViewport,'height',{get:()=>window.__qaViewportHeight??window.innerHeight})})
  page.on('pageerror',error=>errors.push(error.message))
  await context.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url())
   if(!['GET','HEAD'].includes(request.method())){
    if(url.pathname==='/api/reservations'&&request.method()==='POST'){
     const payload=request.postDataJSON();posts.push(payload)
     await new Promise(resolve=>setTimeout(resolve,250))
     return route.fulfill(refuse?{status:409,json:{message:'QA_SERVER_REFUSAL'}}:{json:{reservationId:'qa-reservation',publicToken:'qa-only-token',reference:'QA-REQUEST-0042',holdExpiresAt:'2026-05-01T10:00:00Z',checkoutMethod:'pay_later',payment:{mode:payload.paymentMode,amountDh:0,currency:'MAD'}}})
    }
    unexpectedWrites.push(request.method()+' '+url.pathname);return route.fulfill({status:405,json:{message:'Blocked QA write'}})
   }
   if(url.hostname==='wa.me')whatsappUrl=url.href
   if(url.origin!==base&&!['data:','blob:'].includes(url.protocol))return route.abort()
   if(url.pathname==='/api/vehicles')return route.fulfill({json:vehicles})
   if(url.pathname==='/api/availability'){
    availabilityRequests.push(Object.fromEntries(url.searchParams))
    if(availability==='error')return route.fulfill({status:503,json:{message:'QA offline'}})
    if(availability==='partial')return route.fulfill({json:{pickupAt:url.searchParams.get('pickupAt'),returnAt:url.searchParams.get('returnAt'),availability:{}}})
    return route.fulfill({json:{pickupAt:url.searchParams.get('pickupAt'),returnAt:url.searchParams.get('returnAt'),availability:Object.fromEntries(vehicles.map(v=>[v.slug,availability!=='unavailable']))}})
   }
   return route.continue()
  })
  async function language(){await expect.poll(async()=>{await page.locator('#client-language').selectOption(locale);return page.evaluate(()=>document.documentElement.lang+'/'+document.documentElement.dir)},{timeout:15000}).toBe(locale+'/'+(locale==='ar'?'rtl':'ltr'))}
  const next=async()=>{const button=page.locator('.form-actions').getByRole('button',{name:copy.next,exact:true});if(await button.isEnabled())await button.click();else await expect(button).toBeDisabled()}
  const back=()=>page.locator('.form-actions').getByRole('button',{name:copy.back,exact:true}).click()
  const stage=number=>expect(page.locator('.wizard-progress')).toHaveText(copy.wizardProgress.replace('{step}',String(number)))
  async function invalid(field,key){if(await page.locator('.wizard-progress').textContent()===copy.wizardProgress.replace('{step}','1')&&!await page.locator('.form-actions').getByRole('button',{name:copy.next,exact:true}).isEnabled()){await expect(page.locator('.availability-note')).toHaveText(copy[key]);return}await expect(page.locator('#'+field)).toBeFocused();await expect(page.locator('#'+field+'-error')).toHaveText(copy[key]);await expect(page.locator('#'+field)).toHaveAttribute('aria-invalid','true');await expect(page.locator('#'+field)).toHaveAttribute('aria-describedby',field+'-error')}
  async function clean(){assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'horizontal overflow');const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();assert.deepEqual(scan.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[])}
  async function capture(name){await page.evaluate(()=>window.scrollTo(0,0));await clean();await page.screenshot({path:resolve(out,`${name}-${locale}-${width}.png`),fullPage:true})}
  async function storageSafe(){const storage=await page.evaluate(()=>({session:Object.fromEntries(Object.entries(sessionStorage)),local:Object.fromEntries(Object.entries(localStorage))}));const saved=JSON.parse(storage.session['btm-trip']);assert.deepEqual(Object.keys(saved).sort(),['dropoff','end','pickup','start']);for(const value of ['QA Person','0612345678','qa@example.test','QA address','QA flight','QA comment'])assert.equal(JSON.stringify(storage).includes(value),false)}
  await page.goto(base+'/vehicules/'+vehicle.slug,{waitUntil:'networkidle'})
  await page.evaluate(()=>{sessionStorage.removeItem('btm-trip')})
  await page.locator('.client-detail-action-bar a').click();await expect(page).toHaveURL(base+'/reservation?vehicle='+vehicle.slug);await language()
  assert.equal(await page.locator('.client-tab-bar').count(),0)
  assert.equal(await page.locator('.booking-steps li').count(),4)
  await expect(page.locator('#wizard-vehicle')).toHaveValue(vehicle.slug)
  await next();await invalid('wizard-start','errDates')
  await page.locator('#wizard-start').fill('2020-05-01T10:00');await page.locator('#wizard-end').fill(trip.end);await next();await invalid('wizard-start','errPast')
  await page.locator('#wizard-start').fill(trip.start);await page.locator('#wizard-end').fill('2026-05-03T10:00');await next();await invalid('wizard-end','errMinDays')
  await page.locator('#wizard-end').fill('2026-07-30T10:01');await next();await invalid('wizard-end','clientErrMaxDays');await page.waitForTimeout(400);assert.equal(availabilityRequests.length,0);assert.equal(posts.length,0)
  await page.locator('#wizard-end').fill('2026-07-30T10:00');await expect(page.locator('.availability-note')).toHaveText(copy.clientAvailableDates);await expect(page.locator('#wizard-end')).toHaveAttribute('max','2026-07-30T10:00')
  await page.locator('#wizard-end').fill(trip.end)
  await expect(page.locator('.availability-note')).toHaveText(copy.clientAvailableDates)
  availability='unavailable';await page.locator('#wizard-end').fill('2026-05-09T10:00');await expect(page.locator('.availability-note')).toHaveText(copy.unavailableForDates);await next();await invalid('wizard-vehicle','errUnavailable')
  availability='error';await page.locator('#wizard-end').fill(trip.end);await expect(page.locator('.availability-note')).toHaveText(copy.clientAvailabilityError)
  assert.equal((await page.locator('.availability-note').textContent()).includes(copy.clientAvailableDates),false)
  availability='available';await page.getByRole('button',{name:copy.clientRetryAvailability,exact:true}).click();await expect(page.locator('.availability-note')).toHaveText(copy.clientAvailableDates)
  await capture('step-1');assert.equal(posts.length,0)
  await next();await stage(2);await expect(page.locator('.booking-panel')).toBeFocused()
  await page.locator('#wizard-pickup').selectOption('delivery');await page.locator('#wizard-dropoff').selectOption('airport')
  await next();await invalid('wizard-address','errAddress');assert.equal(posts.length,0)
  await page.locator('#wizard-address').fill('QA address');await page.locator('.check-option input').first().check()
  await capture('step-2')
  // Back retains the actual delivery route but date validation uses neutral places.
  await back();await stage(1);await next();await stage(2);await expect(page.locator('#wizard-address')).toHaveValue('QA address');await next();await stage(3)
  await next();await invalid('wizard-name','errName')
  await page.locator('#wizard-name').fill('QA Person');await next();await invalid('wizard-phone','errPhone')
  await page.locator('#wizard-phone').fill('0612345678');await page.locator('#wizard-email').fill('bad');await next();await invalid('wizard-email','errEmail')
  await page.locator('#wizard-email').fill('qa@example.test');await page.locator('#wizard-flight').fill('QA flight');await page.locator('#wizard-comment').fill('QA comment')
  await capture('step-3');await storageSafe();assert.equal(posts.length,0)
  if(width===360){await page.locator('#wizard-phone').focus();await page.evaluate(()=>{window.__qaViewportHeight=400;visualViewport.dispatchEvent(new Event('resize'))});await expect(page.locator('.booking-wizard')).toHaveClass(/wizard-keyboard-open/);await expect(page.locator('.wizard-price-bar')).toBeHidden();await page.evaluate(()=>{window.__qaViewportHeight=innerHeight;visualViewport.dispatchEvent(new Event('resize'))});await expect(page.locator('.wizard-price-bar')).toBeVisible()}
  // Navigation warning cancels an internal link and browser Back.
  await back();await back();await stage(1)
  let dialogs=0
  const dismiss=async dialog=>{dialogs++;assert.equal(dialog.type(),'confirm');assert.equal(dialog.message(),copy.wizardLeave);await dialog.dismiss()}
  page.on('dialog',dismiss)
  await page.locator('.form-actions a').click();await expect(page).toHaveURL(base+'/reservation?vehicle='+vehicle.slug);await expect(page.locator('#wizard-vehicle')).toHaveValue(vehicle.slug)
  await page.evaluate(()=>history.back());await expect.poll(()=>dialogs).toBe(2);await expect(page).toHaveURL(base+'/reservation?vehicle='+vehicle.slug)
  page.off('dialog',dismiss)
  await next();await next();await expect(page.locator('#wizard-name')).toHaveValue('QA Person');await next();await stage(4);await expect(page.locator('.booking-panel')).toBeFocused()
  await expect(page.locator('.recap-total')).toContainText(scenarioMoney);await expect(page.locator('.recap-deposit')).toContainText(excessMoney)
  if(scenarioExpected.discountDh>0)await expect(page.locator('.recap-lines')).toContainText(copy.discount)
  await expect(page.locator('.review-contact')).toContainText('QA comment')
  await capture('step-4');assert.equal(posts.length,0)
  if(content.agency.whatsapp){const popupPromise=page.waitForEvent('popup');await page.getByRole('button',{name:copy.clientWhatsappNoBooking,exact:true}).click();const popup=await popupPromise;await expect.poll(()=>whatsappUrl).toMatch(/^https:\/\/wa.me\//);const message=new URL(whatsappUrl).searchParams.get('text');assert.equal(message.includes('QA Person'),true);assert.equal(message.includes(copy.estimateNote),true);assert.equal(posts.length,0);await popup.close()}
  await page.getByRole('button',{name:copy.wizardPriceDetails,exact:true}).click();await expect(page.locator('.client-sheet[open]')).toHaveCount(1);await expect(page.locator('.wizard-price-sheet .side-total')).toContainText(scenarioMoney);await clean();await page.screenshot({path:resolve(out,`price-sheet-${locale}-${width}.png`)});await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:copy.wizardPriceDetails,exact:true})).toBeFocused()
  // Editing dates invalidates review and acceptance; invalid dates cannot skip ahead.
  await page.locator('#wizard-terms').check();await page.locator('.wizard-edit-links button').nth(0).click();await page.locator('#wizard-end').fill('2026-05-02T10:00');await next();await invalid('wizard-end','errMinDays');await page.locator('#wizard-end').fill(trip.end);await next();await next();await next();await stage(4);await expect(page.locator('#wizard-terms')).not.toBeChecked()
  // Editing places requires a delivery address again, without clearing client memory.
  await page.locator('.wizard-edit-links button').nth(1).click();await page.locator('#wizard-address').fill('');await next();await invalid('wizard-address','errAddress');await page.locator('#wizard-address').fill('QA address');await next();await next();await stage(4)
  await page.locator('.form-actions').getByRole('button',{name:copy.submitRequest,exact:true}).click();await invalid('wizard-terms','errTerms');assert.equal(posts.length,0)
  await page.locator('#wizard-terms').check()
  // Time advancing while the form is open must be caught by final validation.
  const expiredAt=Date.parse('2026-05-01T09:00:00.000Z')+300000;await page.clock.setFixedTime(expiredAt);assert.equal(await page.evaluate(()=>Date.now()),expiredAt);await page.locator('.form-actions').getByRole('button',{name:copy.submitRequest,exact:true}).click();await stage(1);await invalid('wizard-start','errPast');assert.equal(posts.length,0);await page.clock.setFixedTime(new Date('2026-04-01T00:00:00Z'));await next();await next();await next();await stage(4)
  await page.locator('.form-actions').getByRole('button',{name:copy.submitRequest,exact:true}).evaluate(button=>{button.click();button.click()})
  await expect(page.locator('.form-error')).toHaveText('QA_SERVER_REFUSAL');await stage(4);assert.equal(posts.length,1)
  await capture('server-refusal')
  refuse=false
  await page.locator('.form-actions').getByRole('button',{name:copy.submitRequest,exact:true}).evaluate(button=>{button.click();button.click()})
  await expect(page.locator('.result-box strong')).toHaveText(copy.wizardSent);assert.equal(posts.length,2)
  const payload=posts[1],instants={start:'2026-05-01T09:00:00.000Z',end:'2026-05-08T09:00:00.000Z'}
  assert.ok(availabilityRequests.some(q=>q.pickupAt===instants.start&&q.returnAt===instants.end),'availability uses Casablanca instants')
  assert.deepEqual(Object.keys(payload).sort(),['vehicleSlug','pickupAt','returnAt','pickupLocation','returnLocation','deliveryAddress','flightNumber','locale','optionIds','paymentMode','checkoutMethod','termsAccepted','customer'].sort())
  assert.equal(payload.vehicleSlug,vehicle.slug);assert.equal(payload.pickupAt,instants.start);assert.equal(payload.returnAt,instants.end);assert.equal(payload.pickupLocation,'delivery');assert.equal(payload.returnLocation,'airport');assert.equal(payload.deliveryAddress,'QA address');assert.equal(payload.flightNumber,'QA flight');assert.equal(payload.locale,locale);assert.equal(payload.paymentMode,content.agency.payment.mode);assert.equal(payload.checkoutMethod,'pay_later');assert.equal(payload.termsAccepted,true);assert.deepEqual(payload.optionIds,[content.rentalOptions[0].id]);assert.deepEqual(payload.customer,{name:'QA Person',phone:'0612345678',email:'qa@example.test',message:'QA comment'});assert.deepEqual(posts[0],posts[1])
  await expect(page.locator('.status-grid')).toContainText(copy.noPaymentRecorded);await expect(page.locator('.status-grid')).toContainText('QA-REQUEST-0042');assert.equal(await page.locator('a[href*="/reservation/contrat"],a[href*="/reservation/recu"]').count(),0);assert.equal(await page.locator('.wizard-progress').count(),0)
  await capture('result');await storageSafe()
  assert.deepEqual(unexpectedWrites,[]);assert.deepEqual(errors,[])
  // Reload retains dates/places, clears every personal field and result/token.
  await page.reload({waitUntil:'networkidle'});await language();await stage(1);await expect(page.locator('#wizard-start')).toHaveValue(trip.start);await next();await stage(2);await expect(page.locator('#wizard-pickup')).toHaveValue('delivery');await expect(page.locator('#wizard-address')).toHaveValue('');await page.locator('#wizard-address').fill('QA address');await next();await stage(3);for(const field of ['name','phone','email','flight','comment'])await expect(page.locator('#wizard-'+field)).toHaveValue('')
  await page.locator('#wizard-name').fill('QA Person');await page.locator('#wizard-phone').fill('0612345678');await next();await stage(4);await expect(page.locator('.review-contact')).not.toContainText(copy.email);assert.equal(posts.length,2)
  results.push({locale,width,zone,status:'passed',mockedPosts:posts.length,captures:7,noUnexpectedWrites:true,noRuntimeErrors:true,axe:'no WCAG A/AA violations'})
  console.log('Passed '+locale+' '+width+'px '+zone);await context.close()
 }
 writeFileSync(resolve(out,'results.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2))
}finally{await browser?.close();server.kill();backend.close();closeSync(log)}
