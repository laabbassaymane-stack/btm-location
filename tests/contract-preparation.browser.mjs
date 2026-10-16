import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {createServer} from 'node:http'
import {chromium} from '@playwright/test'

// Exercise the actual React form against a controlled API, without live data.
const bundle=await build({stdin:{contents:`import React from 'react';import {createRoot} from 'react-dom/client';import {ContractPreparation} from './components/contract-preparation';createRoot(document.getElementById('root')).render(<ContractPreparation reservation="test-booking" onSaved={()=>{}}/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',define:{'process.env.NODE_ENV':'"production"'},jsx:'automatic'})
let signed=false,rejectSave=false,puts=0
const signature={id:'signed-document',signedAt:'2026-10-08T15:37:03Z'}
const details={vehicleName:'Volkswagen Golf',registration:'DEMO-006',insuranceExcess:'3500',driverIdentity:'TEST-CIN',driverLicense:'TEST-LICENCE',driverLicenseExpiry:'2030-01-01',driverBirthPlace:''}
const server=createServer((req,res)=>{
 if(req.url==='/bundle.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle.outputFiles[0].text);return}
 if(req.url.startsWith('/api/gestion/contracts')){
  res.setHeader('Content-Type','application/json')
  if(req.method==='PUT'){
   puts++
   if(rejectSave){signed=true;res.statusCode=409;res.end(JSON.stringify({message:'Le contrat est déjà signé et ne peut plus être modifié.'}));return}
   res.end(JSON.stringify({details}));return
  }
  res.end(JSON.stringify({details,defaults:details,signedContract:signed?signature:null}));return
 }
 res.setHeader('Content-Type','text/html');res.end('<html><body><div id="root"></div><script src="/bundle.js"></script></body></html>')
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
let browser
try{
 browser=await chromium.launch({headless:true,channel:process.env.CONTRACT_TEST_BROWSER||'msedge'})
 const page=await browser.newPage()
 const url=`http://127.0.0.1:${server.address().port}`
 await page.goto(url)
 await page.getByText('Préparer le contrat BTM DRIVE',{exact:true}).click()
 const birth=page.getByLabel('Lieu de naissance',{exact:true})
 await birth.waitFor()
 assert.equal(await birth.isEnabled(),true)
 await birth.fill('Missour')
 await page.getByRole('button',{name:'Enregistrer les informations du contrat'}).click()
 await page.getByRole('status').filter({hasText:'Informations enregistrées'}).waitFor()
 assert.equal(puts,1)
 // Client signs in another tab: the stale admin form must surface the error,
 // refresh signed metadata, discard unsaved data and lock every control.
 rejectSave=true
 await birth.fill('Autre lieu')
 await page.getByRole('button',{name:'Enregistrer les informations du contrat'}).click()
 await page.getByRole('alert').waitFor()
 assert.match(await page.getByRole('alert').innerText(),/déjà signé/)
 await page.waitForFunction(()=>document.activeElement?.getAttribute('role')==='alert')
 assert.equal(await birth.inputValue(),'')
 assert.equal(await birth.isDisabled(),true)
 assert.equal(await page.locator('input:enabled').count(),0)
 assert.equal(await page.getByRole('button',{name:'Contrat signé — non modifiable',exact:true}).isDisabled(),true)
 await page.reload()
 await page.getByText('Préparer le contrat BTM DRIVE',{exact:true}).click()
 await page.getByRole('link',{name:'Télécharger le contrat signé en PDF'}).waitFor()
 assert.equal(await birth.isDisabled(),true)
 assert.equal(await page.getByRole('button',{name:'Reprendre les données du véhicule réservé'}).isDisabled(),true)
 assert.equal(puts,2)
 console.log('PASS: unsigned save feedback, concurrent signature rejection and focused error, signed fields/buttons locked, archive download available after reload.')
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
