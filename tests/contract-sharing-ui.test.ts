import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'

test('staff contract sharing has no in-agency signing action and preserves review safeguards',()=>{
  const source=readFileSync('components/contract-link.tsx','utf8')
  assert.doesNotMatch(source,/Signer à l’agence|remettez l’écran|href=\{link\.url\}/)
  assert.match(source,/Partager le contrat via WhatsApp/)
  assert.match(source,/signatureWhatsAppUrl\(link\.url,link\.reference\)/)
  assert.match(source,/\{reviewed\?/)
  assert.match(source,/disabled=\{busy\|\|dirty\}/)
  assert.match(source,/disabled=\{!reviewed\}/)
  assert.match(source,/user\?\.role==='receptionist'/)
  assert.match(source,/SignedContractView/)
  assert.match(source,/user\?\.role!=='owner'/)
  assert.match(source,/ready=1/)
  assert.match(source,/ne confirme ni l’envoi ni la signature/)
})
