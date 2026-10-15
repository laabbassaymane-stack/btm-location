import {test} from 'node:test'
import assert from 'node:assert/strict'
import {isAccountingCorrection} from '../lib/payment-movement'
test('only explicit accounting metadata distinguishes corrections from actual refunds',()=>{
 assert.equal(isAccountingCorrection({adjustmentKind:'correction'}),true)
 for(const value of [null,undefined,[],{},'correction',{adjustmentKind:'refund'}])assert.equal(isAccountingCorrection(value),false)
})
