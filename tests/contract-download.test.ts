import assert from 'node:assert/strict'
import test from 'node:test'
import { clientContractDetails, clientContractFields, contractLocationLabel } from '../lib/contract-details'

test('customer contract data excludes every partner-only field',()=>{
  const details=clientContractDetails({
    vehicleName:'Renault Clio',registration:'TEST-PART-001',insuranceExcess:'2500',
    partnerAgency:'PRIVATE AGENCY',partnerContact:'PRIVATE CONTACT',partnerAuthorization:'PRIVATE AUTH',
  })
  assert.equal(details.vehicleName,'Renault Clio')
  for(const key of ['partnerAgency','partnerContact','partnerAuthorization']){
    assert.equal(details[key as keyof typeof details],undefined)
    assert.equal(Object.hasOwn(clientContractFields,key),false)
  }
})

test('contract locations use customer-facing labels',()=>{
  assert.equal(contractLocationLabel('agency'),'Agence à Casablanca')
  assert.equal(contractLocationLabel('airport'),'Aéroport Mohammed V')
  assert.equal(contractLocationLabel('delivery'),'Livraison à une adresse')
  assert.equal(contractLocationLabel('Adresse personnalisée'),'Adresse personnalisée')
})
