import assert from 'node:assert/strict'
import test from 'node:test'
import {POST} from '../app/api/payments/demo/route'

test('the former demo endpoint cannot create a simulated payment',async()=>{
  const response=await POST()
  assert.equal(response.status,410)
  assert.equal(response.headers.get('cache-control'),'no-store')
  assert.deepEqual(await response.json(),{message:'Le paiement de démonstration est désactivé. Choisissez le règlement auprès de l’agence.'})
})
