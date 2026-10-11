import assert from 'node:assert/strict'
import AxeBuilder from '@axe-core/playwright'

export async function checkOnboarding({browser, base, setRole, out, resolve}) {
 let checks=0
 for(const role of ['owner','receptionist']) {
  setRole(role)
  const context=await browser.newContext({reducedMotion:'reduce'}),page=await context.newPage(),errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  for(const width of [360,390,768,1440]) {
   await page.setViewportSize({width,height:900});await page.goto(base+'/gestion')
   if(width!==360)await page.getByRole('button',{name:'Revoir l’accueil',exact:true}).click()
   const welcome=page.getByRole('dialog',{name:'Bienvenue chez BTM DRIVE'})
   await welcome.waitFor();if(width===390)await page.screenshot({path:resolve(out,`product-welcome-${role}.png`)});await welcome.getByRole('button',{name:'Continuer',exact:true}).click()
   await welcome.getByRole('button',{name:'Commencer la visite',exact:true}).click()
   const bubble=page.getByRole('region',{name:'Visite guidée de la page',exact:true})
   await bubble.waitFor();await page.locator('.btm-tour-spotlight').waitFor()
   assert.equal(await page.locator('.btm-tour-shade').count(),4)
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
   const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
   assert.deepEqual(scan.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[])
   await page.screenshot({path:resolve(out,`product-tour-${role}-${width}.png`)})
   const rect=await bubble.boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=width&&rect.y>=0&&rect.y+rect.height<=900)
   await bubble.getByRole('button',{name:'Suivant',exact:true}).click()
   await bubble.getByRole('heading',{name:'Tableau de bord',exact:true}).waitFor()
   await bubble.getByRole('button',{name:'Précédent',exact:true}).click()
   await page.keyboard.press('Tab')
   assert.ok(await page.evaluate(()=>Boolean(document.activeElement.closest('.btm-tour-bubble,.cb-sidebar nav,.cb-bottom-nav'))))
   await page.keyboard.press('Escape');await bubble.waitFor({state:'hidden'})
   await page.reload();await page.getByRole('button',{name:'Premiers pas',exact:true}).waitFor()
   assert.equal(await page.locator('.btm-tour-bubble').count(),0);assert.equal(await page.locator('dialog[open]').count(),0)
   checks++
  }
  await page.getByRole('button',{name:/Ma checklist/}).click()
  const checklist=page.getByRole('region',{name:'Checklist de prise en main'})
  assert.equal(await checklist.getByRole('checkbox').count(),role==='owner'?6:5)
  await checklist.getByRole('checkbox').first().check();await page.reload()
  await page.getByRole('button',{name:/Ma checklist/}).click()
  assert.equal(await page.getByRole('region',{name:'Checklist de prise en main'}).getByRole('checkbox').first().isChecked(),true)
  await page.screenshot({path:resolve(out,`product-checklist-${role}.png`)})
  checks++
  const hrefs=await page.locator('.cb-sidebar nav a').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href')))
  for(const href of hrefs.filter(href=>href!=='/gestion')) {
   await page.goto(base+href)
   const bubble=page.getByRole('region',{name:'Visite guidée de la page',exact:true})
   await bubble.waitFor();await page.locator('.btm-tour-spotlight').waitFor()
   while(await bubble.getByRole('button',{name:'Suivant',exact:true}).count()) await bubble.getByRole('button',{name:'Suivant',exact:true}).click()
   await bubble.getByRole('button',{name:'Terminer',exact:true}).click()
   await page.reload();await page.getByRole('button',{name:'Premiers pas',exact:true}).waitFor()
   assert.equal(await page.locator('.btm-tour-bubble').count(),0)
   checks++
  }
  await page.goto(base+'/gestion/reservations')
  await page.getByRole('button',{name:'Premiers pas',exact:true}).click()
  const pageTour=page.getByRole('region',{name:'Visite guidée de la page',exact:true})
  for(let i=0;i<4;i++)await pageTour.getByRole('button',{name:'Suivant',exact:true}).click()
  await pageTour.getByRole('button',{name:'Ouvrir le formulaire guidé'}).click()
  const formTour=page.getByRole('region',{name:'Visite guidée du formulaire',exact:true})
  await formTour.waitFor();await page.locator('[data-tour="booking-name"] input').waitFor()
  for(const width of [390,1440]) {
   await page.setViewportSize({width,height:900})
   if(width===1440)await page.getByRole('button',{name:'Me guider dans le formulaire'}).click()
   while(!await formTour.getByRole('heading',{name:'Écrire le nom complet',exact:true}).count())await formTour.getByRole('button',{name:'Suivant',exact:true}).click()
   const name=page.locator('[data-tour="booking-name"] input')
   await name.click();await name.fill('Client test local')
   if(width===390) {
    await page.setViewportSize({width,height:500})
    await page.waitForTimeout(150)
    const target=await name.boundingBox(),card=await formTour.boundingBox()
    assert.ok(card.y+card.height<=target.y || card.y>=target.y+target.height,'Bubble must not cover the field in a reduced viewport')
    await page.setViewportSize({width,height:900})
   }
   await page.screenshot({path:resolve(out,`product-tour-form-${role}-${width}.png`)})
   await formTour.getByRole('button',{name:'Suivant',exact:true}).click()
   await page.locator('[data-tour="booking-phone"] input').fill('0600000000')
   await formTour.getByRole('button',{name:'Suivant',exact:true}).click()
   await page.locator('[data-tour="booking-dates"] input').fill('2026-11-01T10:00')
   while(await formTour.getByRole('button',{name:'Suivant',exact:true}).count())await formTour.getByRole('button',{name:'Suivant',exact:true}).click()
   await formTour.getByRole('button',{name:'Terminer',exact:true}).click()
   assert.equal(await name.inputValue(),'Client test local')
   assert.equal(await page.locator('dialog[open]').count(),1)
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
   checks++
  }
  await page.keyboard.press('Escape')
  if(role==='receptionist') {
   await page.goto(base+'/gestion/equipe');await page.locator('.cb-app').waitFor()
   assert.equal(await page.getByRole('button',{name:'Premiers pas',exact:true}).count(),0);assert.equal(await page.locator('.btm-tour-bubble').count(),0);checks++
  }
  assert.deepEqual(errors,[]);await context.close()
 }
 setRole('owner')
 const context=await browser.newContext()
 await context.addInitScript(()=>{Storage.prototype.getItem=()=>{throw new Error('Unavailable')};Storage.prototype.setItem=()=>{throw new Error('Unavailable')}})
 const page=await context.newPage();await page.goto(base+'/gestion')
 await page.getByRole('dialog',{name:'Bienvenue chez BTM DRIVE'}).waitFor();await page.getByRole('button',{name:'Plus tard',exact:true}).click()
 await page.getByRole('button',{name:'Premiers pas',exact:true}).click();await page.getByRole('region',{name:'Visite guidée de la page',exact:true}).waitFor();await page.keyboard.press('Escape')
 await context.close()
 console.log(`PASS: ${checks+1} product-tour checks: welcome, spotlights, checklist, all role-visible pages, form input, responsive, keyboard, persistence, storage and WCAG.`)
}
