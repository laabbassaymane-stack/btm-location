import assert from 'node:assert/strict'
import AxeBuilder from '@axe-core/playwright'

export async function checkOnboarding({browser, base, setRole, out, resolve}) {
  let checks = 0
  for (const role of ['owner', 'receptionist']) {
    setRole(role)
    const context = await browser.newContext({reducedMotion:'reduce'})
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    for (const width of [360, 390, 768, 1440]) {
      await page.setViewportSize({width,height:900})
      await page.goto(base+'/gestion')
      if (width !== 360) await page.getByRole('button',{name:'Premiers pas',exact:true}).click()
      const dialog = page.getByRole('dialog',{name:'Premiers pas · Tableau de bord',exact:true})
      await dialog.waitFor()
      await dialog.getByText(`Vous êtes connecté comme ${role==='owner'?'propriétaire':'réceptionniste'}.`,{exact:false}).waitFor()
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
      const scan = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
      assert.deepEqual(scan.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[])
      await page.screenshot({path:resolve(out,`tutorial-${role}-${width}.png`)})
      await dialog.getByRole('button',{name:'Suivant',exact:true}).click()
      await dialog.getByRole('heading',{name:'Découvrir : Tableau de bord'}).waitFor()
      await dialog.getByRole('button',{name:'Précédent',exact:true}).click()
      await dialog.getByRole('button',{name:'Repérer sur la page',exact:true}).click()
      await dialog.waitFor({state:'hidden'})
      assert.equal(await page.locator('.btm-tour-target').count(),1)
      await page.getByRole('button',{name:'Reprendre le tutoriel',exact:true}).click()
      assert.equal(await page.locator('.btm-tour-target').count(),0)
      for(let i=0;i<3;i++) await dialog.getByRole('button',{name:'Suivant',exact:true}).click()
      await dialog.getByRole('button',{name:'Compris, je commence',exact:true}).click()
      await page.reload()
      await page.getByRole('button',{name:'Premiers pas',exact:true}).waitFor()
      assert.equal(await page.locator('dialog[open]').count(),0)
      checks++
    }
    const hrefs = await page.locator('.cb-sidebar nav a').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href')))
    for (const href of hrefs.filter(href=>href!=='/gestion')) {
      await page.goto(base+href)
      const dialog = page.locator('dialog[open]')
      await dialog.waitFor()
      await dialog.getByText('Étape 1 sur 4',{exact:true}).waitFor()
      await page.keyboard.press('Escape')
      await dialog.waitFor({state:'hidden'})
      await page.reload()
      await page.getByRole('button',{name:'Premiers pas',exact:true}).waitFor()
      assert.equal(await page.locator('dialog[open]').count(),0)
      checks++
    }
    if(role==='receptionist') {
      await page.goto(base+'/gestion/equipe')
      await page.locator('.cb-app').waitFor()
      assert.equal(await page.getByRole('button',{name:'Premiers pas',exact:true}).count(),0)
      assert.equal(await page.locator('dialog[open]').count(),0)
      checks++
    }
    assert.deepEqual(errors,[])
    await context.close()
  }
  setRole('owner')
  const context=await browser.newContext()
  await context.addInitScript(()=>{Storage.prototype.getItem=()=>{throw new Error('Storage unavailable')};Storage.prototype.setItem=()=>{throw new Error('Storage unavailable')}})
  const page=await context.newPage()
  await page.goto(base+'/gestion')
  await page.getByRole('dialog',{name:'Premiers pas · Tableau de bord',exact:true}).waitFor()
  await page.getByRole('button',{name:'Passer le tutoriel',exact:true}).click()
  await page.getByRole('button',{name:'Premiers pas',exact:true}).click()
  await page.keyboard.press('Escape')
  await context.close()
  console.log(`PASS: ${checks+1} onboarding checks; owner/receptionist, all visible pages, mobile/desktop, WCAG, replay, persistence, Escape and unavailable storage.`)
}
