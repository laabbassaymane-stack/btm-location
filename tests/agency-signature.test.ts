import test from 'node:test'
import assert from 'node:assert/strict'
import UPNG from '@pdf-lib/upng'
import { validateSignature, signatureDigest } from '../lib/agency-signature'

function png(ink:boolean){const pixels=new Uint8Array(100*40*4);if(ink)for(let x=10;x<90;x++){const i=(20*100+x)*4;pixels[i+3]=255}return 'data:image/png;base64,'+Buffer.from(UPNG.encode([pixels.buffer],100,40,0)).toString('base64')}
const input={name:'Agence Test',role:'Gérant',reason:'Création',revision:0,enabled:true,authorized:true,contractEnabled:false,contractTerms:''}
test('signatures reject empty drawings, malformed PNG and absent authorization',async()=>{
  await assert.rejects(validateSignature({...input,image:png(false)}),/vide/)
  await assert.rejects(validateSignature({...input,image:png(true),authorized:false}),/autorisation/)
  await assert.rejects(validateSignature({...input,image:'data:image/png;base64,aA=='}),/invalide/)
  const result=await validateSignature({...input,image:png(true)});assert.equal(result.name,input.name)
  await assert.rejects(validateSignature({...input,name:'Test 🦄',image:png(true)}),/Caractère/)
})
test('contracts require explicit approval and complete conditions',async()=>{
  await assert.rejects(validateSignature({...input,image:png(true),contractEnabled:true}),/conditions/)
  await assert.rejects(validateSignature({...input,image:png(true),contractEnabled:true,contractTerms:'Conditions '.repeat(20)}),/conditions/)
  assert.equal((await validateSignature({...input,image:png(true),contractEnabled:true,contractTerms:'Conditions '.repeat(20),termsApproved:true})).contractEnabled,true)
  assert.notEqual(signatureDigest('original'),signatureDigest('modifié'))
})
