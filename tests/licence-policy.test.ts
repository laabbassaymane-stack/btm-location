import test from 'node:test'
import assert from 'node:assert/strict'
import {missingContractDetails,type ContractDetails} from '../lib/contract-details'

const now=new Date('2026-10-10T12:00:00Z')
const valid={driverIdentity:'CIN',driverLicense:'PERMIS',driverLicenseDate:'2024-10-12',driverLicenseExpiry:'2030-01-01',insuranceExcess:'2000'}
const check=(details:ContractDetails=valid,start='2026-10-12T12:00:00Z',end='2026-10-15T12:00:00Z')=>missingContractDetails(details,now,end,start)

test('two calendar years are required at pickup, including the exact anniversary',()=>{
 assert.equal(check().length,0)
 assert.ok(check(valid,'2026-10-11T12:00:00Z').some(x=>x.includes('2 ans')))
 assert.ok(check({...valid,driverLicenseDate:''}).some(x=>x.includes('Délivrance')))
 assert.ok(check({...valid,driverLicenseDate:'2024-02-30'}).some(x=>x.includes('date invalide')))
 assert.ok(check({...valid,driverLicenseDate:'2028-01-01'}).some(x=>x.includes('2 ans')))
})
test('expiry must cover the complete rental through the Casablanca return day',()=>{
 assert.equal(check({...valid,driverLicenseExpiry:'15/10/2026'}).length,0)
 assert.ok(check({...valid,driverLicenseExpiry:'2026-10-14'}).some(x=>x.includes('date de retour')))
 assert.ok(check({...valid,driverLicenseExpiry:'2026-10-15'},undefined,'2026-10-15T23:30:00Z').some(x=>x.includes('date de retour')))
})
test('the same checks apply to an additional driver',()=>{
 const details={...valid,secondName:'Second',secondIdentity:'CIN2',secondLicense:'P2',secondLicenseDate:'13/10/2024',secondLicenseExpiry:'2030-01-01'}
 assert.ok(check(details).some(x=>x.includes('2ème conducteur')&&x.includes('2 ans')))
 assert.equal(check({...details,secondLicenseDate:'12/10/2024'}).length,0)
 assert.ok(check({...details,secondLicenseDate:'12/10/2024',secondLicenseExpiry:'2026-10-14'}).some(x=>x.includes('date de retour')))
})
