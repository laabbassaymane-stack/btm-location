import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {rentalConditionsIntro,rentalConditionsSections} from '../lib/rental-conditions'
import {MIN_LICENSE_YEARS} from '../lib/contract-details'

test('agency-contract summary preserves confirmed licence policy and distinguishes excess from deposit',()=>{
 assert.equal(MIN_LICENSE_YEARS,2)
 assert.match(rentalConditionsSections[0].body,/au moins 2 ans/)
 assert.equal(new Set(rentalConditionsSections.map(s=>s.id)).size,rentalConditionsSections.length)
 const text=rentalConditionsSections.map(s=>s.body).join('\n')
 assert.match(text,/ne doit pas être confondue avec la caution/)
 assert.match(text,/prolongation doit être autorisée/)
 assert.match(text,/aucun barème supplémentaire/)
 assert.doesNotMatch(text,/\d+\s*(DH|€|MAD)/)
 for(const locale of ['fr','en','ar'] as const)assert.ok(rentalConditionsIntro[locale])
 assert.match(rentalConditionsIntro.en,/French-language summary/)
})

test('conditions summary does not approve unrelated legal pages or alter business hours',()=>{
 const source=readFileSync('components/info-pages.tsx','utf8')
 assert.match(source,/isDraft=!isConditions&&!content.legalApproved/)
 assert.match(source,/isConditions\?<RentalConditions\/>/)
 assert.match(source,/agency.hours\[locale\]/)
 const summary=readFileSync('components/rental-conditions.tsx','utf8')
 assert.match(summary,/lang="fr" dir="ltr"/)
 assert.doesNotMatch(summary,/dangerouslySetInnerHTML/)
})
