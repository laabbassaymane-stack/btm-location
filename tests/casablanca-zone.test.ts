import assert from 'node:assert/strict'
import {test} from 'node:test'
import zone from '../lib/casablanca-zone.json'
import {CASABLANCA_TZ_VERSION,casablancaOffsetSeconds,casablancaTimeToIso,casablancaLocalTime,formatCasablanca} from '../lib/casablanca-time'

test('IANA 2026e rules preserve historical offsets and apply September 2026 UTC transition',()=>{
 assert.equal(CASABLANCA_TZ_VERSION,'2026e')
 assert.equal(casablancaTimeToIso('2026-07-10T10:00'),'2026-07-10T09:00:00.000Z')
 assert.equal(casablancaTimeToIso('2026-02-20T10:00'),'2026-02-20T10:00:00.000Z')
 assert.equal(casablancaTimeToIso('2026-11-10T10:00'),'2026-11-10T10:00:00.000Z')
 assert.equal(casablancaTimeToIso('2030-11-10T10:00'),'2030-11-10T10:00:00.000Z')
 assert.equal(casablancaLocalTime('2026-09-20T00:59:59Z'),'2026-09-20T01:59')
 assert.equal(casablancaLocalTime('2026-09-20T01:00:00Z'),'2026-09-20T01:00')
 assert.throws(()=>casablancaTimeToIso('2026-09-20T01:30'),/ambiguë/)
})

test('every pinned transition selects the correct old/new offset at its exact boundary',()=>{
 assert.equal(zone.untils.length,zone.offsetSeconds.length)
 zone.untils.forEach((until,index)=>{
  if(until===null)return
  assert.equal(casablancaOffsetSeconds(until-1),zone.offsetSeconds[index])
  assert.equal(casablancaOffsetSeconds(until),zone.offsetSeconds[index+1])
 })
})

test('conversion and locale labels do not consult the runtime Casablanca timezone database',()=>{
 const original=Intl.DateTimeFormat
 try {
  Intl.DateTimeFormat=function(locale,options){
   assert.equal(options?.timeZone,'UTC')
   return new original(locale,options)
  } as typeof Intl.DateTimeFormat
  assert.equal(casablancaTimeToIso('2026-11-10T10:00'),'2026-11-10T10:00:00.000Z')
  assert.match(formatCasablanca('2026-11-10T10:00:00Z'),/10:00/)
  assert.match(formatCasablanca('2026-07-10T09:00:00Z'),/10:00/)
 } finally {Intl.DateTimeFormat=original}
})
