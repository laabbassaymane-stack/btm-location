import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn, execFileSync } from 'node:child_process'
import { chromium } from '@playwright/test'

// Mocked read-only fixtures: no Supabase stack, remote data or real accounts.
const base = 'http://localhost:3107'
const startAt = '2026-10-03T23:09:00Z', endAt = '2026-10-09T18:09:00Z'
const format = value => new Intl.DateTimeFormat('fr-MA', {
  timeZone:'Africa/Casablanca', dateStyle:'medium', timeStyle:'short',
}).format(new Date(value))
const reservation = {
  id:'10000000-0000-0000-0000-000000000001', reference:'TEST-TIME',
  clientName:'TEST Client', clientPhone:'0600000000', vehicleName:'TEST Car',
  startAt, endAt, startLabel:format(startAt), endLabel:format(endAt),
  startDay:'2026-10-04', endDay:'2026-10-09', pickupLocation:'Agence', returnLocation:'Agence',
  status:'confirmed', paymentStatus:'unpaid', totalDh:960, paidDh:0, notes:'TEST',
}

test('booking screens ignore outdated browser Morocco offsets', {timeout:120000}, async () => {
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next','dev','--port','3107'], {
    env:{...process.env, BTM_TEAM_TEST:'1', NEXT_PUBLIC_SUPABASE_URL:'', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'',
      CMS_DATA_DIR:`${process.cwd()}/.next/team-tests/time-display-cms`, DATABASE_URL:'', BLOB_READ_WRITE_TOKEN:''},
    stdio:'ignore', windowsHide:true,
  })
  let browser
  try {
    for(let i=0; i<100; i++) {
      try { if((await fetch(`${base}/gestion/connexion`)).ok) break } catch {}
      await new Promise(resolve=>setTimeout(resolve,500))
    }
    browser = await chromium.launch({channel:'chrome',headless:true})
    const page = await browser.newPage()
    await page.addInitScript(() => {
      const Original = Intl.DateTimeFormat
      Intl.DateTimeFormat = function(locales, options) {
        return new Original(locales, options?.timeZone === 'Africa/Casablanca'
          ? {...options, timeZone:'UTC'} : options)
      }
      Intl.DateTimeFormat.prototype = Original.prototype
      Intl.DateTimeFormat.supportedLocalesOf = Original.supportedLocalesOf.bind(Original)
    })
    await page.route('**/api/gestion/**', async route => {
      const path = new URL(route.request().url()).pathname
      const data = path.endsWith('/session')
        ? {user:{id:'test',name:'TEST Owner',email:'test@example.test',role:'owner'}}
        : path.endsWith('/data/reservations') ? [reservation]
        : path.endsWith('/data/vehicles') ? [] : {message:'TEST: section not needed'}
      await route.fulfill({status:path.includes('franchise-assurance')?503:200,json:data})
    })
    await page.goto(`${base}/gestion/reservations`)
    await page.getByRole('row').filter({hasText:reservation.reference}).getByText(reservation.startLabel).waitFor()
    await page.getByRole('button',{name:'Ouvrir',exact:true}).click()
    await page.getByRole('region',{name:'Dossier TEST-TIME'}).getByText(reservation.startLabel,{exact:true}).waitFor()
    assert.equal(await page.evaluate(value=>new Intl.DateTimeFormat('fr-MA',{
      timeZone:'Africa/Casablanca',hour:'2-digit',minute:'2-digit',
    }).format(new Date(value)),startAt),'23:09','browser deliberately has wrong offset')
    await page.goto(`${base}/gestion/planning`)
    await page.getByLabel('À partir du').fill('2026-10-04')
    await page.getByText(`TEST Client · ${reservation.startLabel}`,{exact:true}).waitFor()
    const eventDay = await page.getByText(`TEST Client · ${reservation.startLabel}`,{exact:true})
      .evaluate(element=>element.closest('section').querySelector('h2').textContent)
    assert.match(eventDay,/4 octobre/)
    await page.goto(`${base}/gestion`)
    await page.getByText(reservation.startLabel,{exact:true}).waitFor()
    const contract = {
      id:'TEST-CONTRACT', reservationId:reservation.id, reference:reservation.reference,
      createdAt:startAt, expiresAt:endAt, bookingHash:'test',
      agency:{name:'TEST Agency',address:'TEST Address',phone:'0600000000',email:'test@example.test'},
      customer:{name:reservation.clientName,phone:reservation.clientPhone,email:'test@example.test'},
      vehicle:{name:reservation.vehicleName,registration:'TEST',deposit:2500,includedKm:200,extraKm:1},
      pickupAt:startAt,returnAt:endAt,pickupLocation:'Agence',returnLocation:'Agence',dailyRate:320,total:960,
      terms:'TEST Conditions',agencySignature:{name:'TEST Owner',role:'Owner',image:'',revision:1},clientSignature:null,
    }
    await page.route('**/api/reservations/contract?**', route=>route.fulfill({json:{
      contract,hash:'test',dateLabels:{[startAt]:format(startAt),[endAt]:format(endAt)},
    }}))
    await page.goto(`${base}/reservation/contrat?reservation=${reservation.id}&token=test`)
    await page.getByText(`${format(startAt)} · Agence`,{exact:true}).waitFor()
  } finally {
    await browser?.close()
    if(server.exitCode===null) {
      if(process.platform==='win32') execFileSync('taskkill',['/PID',String(server.pid),'/T','/F'],{stdio:'ignore'})
      else server.kill()
    }
  }
})
