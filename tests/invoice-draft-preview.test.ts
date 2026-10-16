import assert from 'node:assert/strict'
import test from 'node:test'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {InvoiceDraftPreview,type InvoiceDraftSummary} from '../components/invoice-draft-preview'
import {moneyDh} from '../lib/admin-types'

const summary:InvoiceDraftSummary={reference:'BTM-QA',vehicle:'QA car',rentalTotal:1170,extraTotal:200,total:1370,paid:1370,balance:0,missing:[]}

test('invoice preparation displays server totals and settled retention without adding the guarantee',()=>{
  const html=renderToStaticMarkup(createElement(InvoiceDraftPreview,{summary}))
  for(const label of ['Récapitulatif avant émission','Location','Frais de retour approuvés','Total à facturer','Déjà réglé (location et frais)','Reste à régler'])assert.ok(html.includes(label),label)
  for(const amount of [1170,200,1370,0])assert.ok(html.includes(moneyDh(amount)))
  assert.ok(html.includes('frais déjà réglés par retenue'))
  assert.ok(html.includes('aucun numéro'))
  assert.ok(!html.includes('3.000'))
  assert.ok(!html.includes('<button'))
})

test('invoice preview preserves partial balances, escaped names and missing-field guidance',()=>{
  const html=renderToStaticMarkup(createElement(InvoiceDraftPreview,{summary:{...summary,reference:'<script>QA</script>',paid:1245,balance:125,missing:['adresse de facturation']}}))
  assert.ok(html.includes(moneyDh(1245)))
  assert.ok(html.includes(moneyDh(125)))
  assert.ok(html.includes('À compléter : adresse de facturation.'))
  assert.ok(!html.includes('<script>'))
  assert.ok(html.includes('&lt;script&gt;'))
})
