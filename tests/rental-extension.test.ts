import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseExtensionDays,extensionWhatsAppUrl,type RentalExtension} from '../lib/rental-extension'
import {extensionPrint} from '../lib/extension-print'
import {projectAdministrativeRow} from '../lib/admin-archive'
test('extensions allow whole additional days and prepare WhatsApp without sending anything',()=>{
 for(const v of [0,31,-1,1.5,'2',null])assert.throws(()=>parseExtensionDays(v))
 assert.equal(parseExtensionDays(1),1)
 const url=extensionWhatsAppUrl('https://test.local/reservation/prolongation?id=test&token=test','TEST-ONLY')
 assert.match(decodeURIComponent(url),/avenant.*TEST-ONLY/)
 assert.throws(()=>extensionWhatsAppUrl('https://test.local/reservation/contrat?id=test&token=test','TEST'))
})

test('owner administrative extension export omits tokens, internal requests and signature/copy bytes',()=>{
 const row=projectAdministrativeRow('signed_rental_extensions',{id:'TEST',token:'SECRET',paper_content:'PRIVATE-COPY',request:{reason:'INTERNAL'},baseline:{customer:'PRIVATE'},document:{reference:'TEST',dailyRate:390,total:2030,documentHash:'HASH',agencySignature:{image:'PNG'}},signature:{method:'paper',name:'TEST',signedAt:'2030',recordedBy:'STAFF',attachmentHash:'HASH',image:'PNG'}})
 assert.deepEqual(row,{id:'TEST',document:{reference:'TEST',dailyRate:390,total:2030,documentHash:'HASH'},signature:{method:'paper',name:'TEST',signedAt:'2030',recordedBy:'STAFF',attachmentHash:'HASH'}})
})
test('printable extension escapes client data and clearly distinguishes draft from signed',()=>{
 const e={id:'TEST',status:'awaiting_signature',document:{reference:'TEST',customerName:'<script>BAD</script>',vehicleName:'TEST',registration:'DEMO',agencyName:'TEST',agencySignature:{name:'TEST',image:''},originalContractId:'TEST-ORIGINAL',originalContractHash:'HASH',oldReturnAt:'2030-01-01T10:00:00Z',returnAt:'2030-01-02T10:00:00Z',days:1,dailyRate:100,dailyOptions:20,extraAmount:120,oldTotal:300,total:420,documentHash:'DOC-HASH'}} as RentalExtension
 const html=extensionPrint(e)
 assert.match(html,/PROJET/);assert.match(html,/&lt;script&gt;BAD/);assert.doesNotMatch(html,/<script>/)
 assert.match(html,/contrat initial reste inchangé/);assert.match(html,/ne prouve pas un paiement/)
})
