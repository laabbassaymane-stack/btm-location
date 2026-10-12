import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { writeFile } from 'node:fs/promises'
import { test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'
import { chromium } from '@playwright/test'
import {createRequire} from 'node:module'
const UPNG=createRequire(import.meta.url)('@pdf-lib/upng').default

function integrityInk(seed){
  const pixels=new Uint8Array(400*120*4)
  for(let x=20;x<380;x++){const y=Math.floor(60+25*Math.sin(x/17));for(let t=0;t<3;t++){const i=((y+t)*400+x)*4;pixels[i]=20+seed;pixels[i+1]=30;pixels[i+2]=45;pixels[i+3]=255}}
  const bytes=Buffer.from(UPNG.encode([pixels.buffer],400,120,0))
  return {bytes,image:'data:image/png;base64,'+bytes.toString('base64')}
}
async function prepareIntegrityDocuments(owner,session,id){
  // Real authenticated HTTP paths and genuine local Auth, never trusted proof inserts.
  const current=await request(owner,'/api/gestion/signature')
  const setting=await request(owner,'/api/gestion/signature','PUT',{name:'TEST Agency',role:'Owner',image:integrityInk(11).image,reason:'TEST integrity setup',revision:current.body.signature?.revision??0,enabled:true,authorized:true,contractEnabled:true,contractTerms:'Conditions de location : documents du conducteur, deux ans de permis, validité au retour, état des lieux, règlement de la location et réception de la franchise assurance vérifiés avant remise.',termsApproved:true})
  assert.equal(setting.status,200,JSON.stringify(setting.body))
  const booking=(await admin.from('reservations').select('*').eq('id',id).single()).data
  const inspected=await request(session,'/api/gestion/operations','PUT',{kind:'inspection',data:{reservationId:id,phase:'Départ',date:new Date(booking.pickup_at).toISOString().slice(0,16),mileage:'1000',fuel:'4/4',damages:'Aucun dommage',clientName:'TEST Guarantee Client',status:'Brouillon'}})
  assert.equal(inspected.status,200,JSON.stringify(inspected.body))
  const form=new FormData();form.append('recordId',inspected.body.record.id);form.append('file',new File([integrityInk(12).bytes],'TEST-departure.png',{type:'image/png'}))
  const upload=await fetch(`${base}/api/gestion/operations/files`,{method:'POST',headers:{origin:base,cookie:[...session.cookies].map(([name,value])=>`${name}=${value}`).join('; ')},body:form})
  assert.equal(upload.status,200,await upload.clone().text())
  const opened=await request(session,'/api/gestion/operations?id='+inspected.body.record.id)
  const validated=await request(session,'/api/gestion/operations','PUT',{kind:'inspection',id:opened.body.record.id,revision:opened.body.record.revision,data:{...opened.body.record.data,status:'Validé',clientApproved:true},signature:integrityInk(13).image})
  assert.equal(validated.status,200,JSON.stringify(validated.body))
  const preparation=await request(owner,'/api/gestion/contracts','PUT',{reservation:id,details:{driverIdentity:'TEST-ID',driverLicense:'TEST-LICENCE',driverLicenseDate:'2020-01-01',driverLicenseExpiry:'2099-01-01',insuranceExcess:String(booking.franchise_assurance_amount)}})
  assert.equal(preparation.status,200,JSON.stringify(preparation.body))
  const path=`/api/reservations/contract?reservation=${id}&token=${booking.public_token}`
  const draft=await request(session,path)
  assert.equal(draft.status,200,JSON.stringify(draft.body))
  const signed=await request(session,path,'POST',{id:draft.body.contract.id,hash:draft.body.hash,name:'TEST Guarantee Client',image:integrityInk(14).image,consent:true})
  assert.equal(signed.status,200,JSON.stringify(signed.body))
}

// Explicitly use CLI local status, never .env.local or a linked remote database.
const config = JSON.parse(execFileSync(process.execPath,
  ['node_modules/supabase/dist/supabase.js', 'status', '-o', 'json'],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }))
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(config.API_URL).hostname))
const api = config.API_URL
const key = config.PUBLISHABLE_KEY ?? config.ANON_KEY
const admin = createClient(api, config.SECRET_KEY ?? config.SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } })
const base = 'http://localhost:3104'
const password = `Team-test-${randomUUID()}!`

function browserSession() {
  const cookies = new Map()
  return {
    cookies,
    auth: createServerClient(api, key, {
      auth: { autoRefreshToken: false },
      cookies: {
        getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
        setAll: values => values.forEach(({ name, value }) => cookies.set(name, value)),
      },
    }),
  }
}

async function request(session, path, method = 'GET', body) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      origin: base,
      'content-type': 'application/json',
      cookie: [...session.cookies].map(([name, value]) => `${name}=${value}`).join('; '),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  for (const value of response.headers.getSetCookie()) {
    const pair = value.split(';')[0]
    const position = pair.indexOf('=')
    session.cookies.set(pair.slice(0, position), pair.slice(position + 1))
  }
  return { status: response.status, body: await response.json().catch(() => null) }
}

async function verifyLink(session, link) {
  const url = new URL(link)
  const result = await session.auth.auth.verifyOtp({
    token_hash: url.searchParams.get('token'),
    type: url.searchParams.get('type'),
  })
  assert.equal(result.error, null, 'setup link verifies successfully')
}

test('team lifecycle through real Auth and HTTP endpoints on local Supabase',
  { timeout: 240_000 }, async t => {
  const server = spawn(process.execPath,
    ['node_modules/next/dist/bin/next', 'dev', '--port', '3104'], {
      env: {
        ...process.env,
        BTM_TEAM_TEST: '1',
        NEXT_PUBLIC_SUPABASE_URL: api,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
        SUPABASE_SECRET_KEY: config.SECRET_KEY ?? config.SERVICE_ROLE_KEY,
        NEXT_PUBLIC_SITE_URL: base,
        CMS_DATA_DIR: `${process.cwd()}/.next/team-tests/cms`,
        DATABASE_URL: '',
        BLOB_READ_WRITE_TOKEN: '',
      },
      stdio: 'ignore',
      windowsHide: true,
    })
  try {
    let ready = false
    for (let attempt = 0; attempt < 120; attempt++) {
      try {
        const response = await fetch(`${base}/api/gestion/session`)
        if (response.status === 401) { ready = true; break }
      } catch { /* server is starting */ }
      await new Promise(resolve => setTimeout(resolve, 500))
    }
    assert.ok(ready, 'isolated test server becomes ready')

    const ownerEmail = `team-owner-${randomUUID()}@example.test`
    const createdOwner = await admin.auth.admin.createUser({
      email: ownerEmail, password, email_confirm: true,
    })
    assert.equal(createdOwner.error, null)
    const ownerId = createdOwner.data.user.id
    assert.equal((await admin.from('profiles').insert({
      id: ownerId, full_name: 'TEST Team Owner', role: 'owner', is_active: true,
    })).error, null)
    const owner = browserSession()
    assert.equal((await request(owner, '/api/gestion/login', 'POST', {
      email: ownerEmail, password,
    })).status, 200)

    await t.test('owner invites; duplicates and anonymous writes are rejected', async () => {
      assert.equal((await request(browserSession(), '/api/gestion/team/invitations', 'POST', {
        name: 'TEST Anonymous', email: `anonymous-${randomUUID()}@example.test`,
      })).status, 401)
    })

    const email = `team-reception-${randomUUID()}@example.test`
    const invited = await request(owner, '/api/gestion/team/invitations', 'POST', {
      name: 'TEST Receptionist', email,
    })
    assert.equal(invited.status, 201)
    const target = invited.body.accountId
    const accountPath = `/api/gestion/team/accounts/${target}`
    assert.equal((await request(owner, '/api/gestion/team/invitations', 'POST', {
      name: 'TEST Duplicate', email,
    })).status, 409)
    assert.equal((await request(owner, accountPath, 'PATCH', { action: 'reactivate' })).status, 400)

    const receptionist = browserSession()
    await t.test('invited session has no management access before password setup', async () => {
      await verifyLink(receptionist, invited.body.setupUrl)
      assert.equal((await request(receptionist, '/api/gestion/data/vehicles')).status, 403)
      assert.equal((await request(receptionist, '/api/gestion/team/activate', 'POST', {
        password: 'short',
      })).status, 400)
      assert.equal((await request(receptionist, '/api/gestion/team/activate', 'POST', {
        password,
      })).status, 200)
    })

    await t.test('receptionist accesses operations but cannot access owner controls', async () => {
      assert.equal((await request(receptionist, '/api/gestion/data/vehicles')).status, 200)
      assert.equal((await request(receptionist, '/api/gestion/data/users')).status, 403)
      assert.equal((await request(receptionist, '/api/gestion/content')).status, 403)
      assert.equal((await request(receptionist, '/api/gestion/archive-administrative')).status, 403)
      assert.equal((await request(receptionist, accountPath, 'PATCH', { action: 'suspend', reason: 'TEST' })).status, 403)
    })

    await t.test('administrative archive is private, owner-only and secret-free', async () => {
      assert.equal((await request(browserSession(), '/api/gestion/archive-administrative')).status, 401)
      const cookie=[...owner.cookies].map(([name,value])=>`${name}=${value}`).join('; ')
      const response=await fetch(`${base}/api/gestion/archive-administrative`,{headers:{cookie}})
      assert.equal(response.status,200)
      assert.equal(response.headers.get('content-type'),'application/json; charset=utf-8')
      assert.match(response.headers.get('content-disposition')??'',/^attachment; filename="BTM-archive-administrative-/)
      assert.equal(response.headers.get('cache-control'),'private, no-store')
      const archive=await response.json()
      assert.equal(archive.schema,'btm-drive-administrative-archive')
      assert.deepEqual(Object.keys(archive.data).sort(),['audit_logs','customers','guarantee_deductions','guarantee_entries','payment_adjustments','payments','reservations','vehicles'])
      for(const [section,rows] of Object.entries(archive.data))assert.equal(archive.counts[section],rows.length)
      assert.doesNotMatch(JSON.stringify(archive),/"(public_token|checkout_payment_key|idempotency_key|request_key|receipt_snapshot|national_id_number|driving_license_number|password|secret[^"]*)"\s*:/i)
    })

    await t.test('suspension blocks an existing session and reactivation restores login', async () => {
      assert.equal((await request(owner, `/api/gestion/team/accounts/${ownerId}`, 'PATCH', {
        action: 'suspend', reason: 'TEST self disable',
      })).status, 400)
      assert.equal((await request(owner, accountPath, 'PATCH', {
        action: 'suspend', reason: 'TEST suspension',
      })).status, 200)
      assert.equal((await request(receptionist, '/api/gestion/data/vehicles')).status, 403)
      assert.ok([401,403].includes((await request(receptionist, '/api/gestion/reservations')).status))
      assert.equal((await request(owner, accountPath, 'PATCH', { action: 'reset_access' })).status, 409)
      assert.equal((await request(owner, accountPath, 'PATCH', { action: 'reactivate' })).status, 200)
      assert.equal((await request(browserSession(), '/api/gestion/login', 'POST', {
        email, password,
      })).status, 200)
    })

    await t.test('staff creation and amendments are atomic, audited, idempotent and preserve payments', async () => {
      const vehicleId = randomUUID()
      assert.equal((await admin.from('vehicles').insert({id:vehicleId,slug:`staff-${vehicleId}`,brand:'TEST',model:'Staff booking',
        registration_number:`STAFF-${vehicleId}`,category:'SUV',transmission:'manual',fuel:'diesel',seats:5,daily_rate:100,security_deposit:1000,status:'active'})).error,null)
      const session=browserSession()
      assert.equal((await request(session,'/api/gestion/login','POST',{email,password})).status,200)
      const start=Date.now()+20*86400000
      const input={requestKey:randomUUID(),vehicleId,channel:'phone',initialStatus:'confirmed',customerId:'',
        customer:{name:'TEST Booking Client',phone:'0600000000',email:''},pickupAt:new Date(start).toISOString(),returnAt:new Date(start+3*86400000).toISOString(),
        pickupLocation:'agency',returnLocation:'agency',deliveryAddress:'',flightNumber:'',paymentMode:'deposit',notes:'TEST staff creation',optionIds:[]}
      assert.equal((await request(browserSession(),'/api/gestion/reservations','POST',input)).status,401)
      assert.equal((await request(session,'/api/gestion/reservations')).status,200)
      const preview=await request(session,'/api/gestion/reservations','POST',{...input,preview:true})
      assert.equal(preview.status,200)
      assert.equal(preview.body.quote.totalAmountDh,300)
      assert.equal((await request(session,'/api/gestion/reservations','POST',{...input,quote:{...preview.body.quote,totalAmountDh:1}})).status,409)
      const saved=await Promise.all([request(session,'/api/gestion/reservations','POST',{...input,quote:preview.body.quote}),request(session,'/api/gestion/reservations','POST',{...input,quote:preview.body.quote})])
      for(const result of saved)assert.ok([200,201].includes(result.status),JSON.stringify(result.body))
      assert.equal(saved[0].body.id,saved[1].body.id)
      const id=saved[0].body.id
      const booking=await admin.from('reservations').select('*').eq('id',id).single()
      assert.equal(booking.data.status,'confirmed');assert.equal(booking.data.channel,'phone');assert.equal(booking.data.created_by,target)
      assert.equal((await admin.from('payments').select('id').eq('reservation_id',id)).data.length,0)
      const audits=await admin.from('audit_logs').select('changed_by,new_data').eq('record_id',id).eq('action','STAFF_CREATE')
      assert.equal(audits.data.length,1);assert.equal(audits.data[0].changed_by,target);assert.equal(audits.data[0].new_data.public_token,undefined)
      assert.equal((await request(session,'/api/gestion/history')).status,403,'receptionist cannot read global history')
      const ownerHistory=await request(owner,`/api/gestion/history?reference=${booking.data.booking_reference}`)
      assert.equal(ownerHistory.status,200,JSON.stringify(ownerHistory.body))
      assert.ok(ownerHistory.body.items.some(item=>item.action==='Réservation créée par le personnel'&&item.actor==='TEST Receptionist'))
      assert.doesNotMatch(JSON.stringify(ownerHistory.body),/public_token|checkout_payment_key|staff_creation_request/)
      assert.equal((await request(session,'/api/gestion/reservations','POST',{...input,requestKey:randomUUID(),quote:preview.body.quote})).status,409)
      const draft={...input,requestKey:randomUUID(),initialStatus:'requested',pickupAt:new Date(start+10*86400000).toISOString(),returnAt:new Date(start+13*86400000).toISOString(),customerId:booking.data.customer_id}
      const draftQuote=await request(session,'/api/gestion/reservations','POST',{...draft,preview:true})
      const draftSaved=await request(session,'/api/gestion/reservations','POST',{...draft,quote:draftQuote.body.quote})
      assert.equal(draftSaved.status,201,JSON.stringify(draftSaved.body))
      const draftBooking=await admin.from('reservations').select('customer_id,status').eq('id',draftSaved.body.id).single()
      assert.equal(draftBooking.data.customer_id,booking.data.customer_id);assert.equal(draftBooking.data.status,'pending')
      // Collections use a separate pending booking so amendment-price assertions stay independent.
      const collectionId=draftSaved.body.id
      const cash={reservationId:collectionId,requestKey:randomUUID(),amountDh:10,method:'cash',notes:'TEST cash received'}
      const retries=await Promise.all([request(session,'/api/gestion/payments','POST',cash),request(session,'/api/gestion/payments','POST',cash)])
      assert.equal(retries[0].status,200,JSON.stringify(retries[0].body));assert.equal(retries[1].status,200)
      assert.equal(retries[0].body.id,retries[1].body.id)
      assert.equal((await request(session,'/api/gestion/payments','POST',{...cash,amountDh:11})).status,409)
      assert.equal((await request(session,'/api/gestion/payments','POST',{...cash,method:'online'})).status,400)
      const transfer={reservationId:collectionId,requestKey:randomUUID(),amountDh:20,method:'transfer',reference:`TEST-BANK-${randomUUID()}`}
      const pending=await request(session,'/api/gestion/payments','POST',transfer)
      assert.equal(pending.status,200,JSON.stringify(pending.body));assert.equal(pending.body.status,'pending')
      const receptionistNotifications=await request(session,'/api/gestion/financial-notifications')
      assert.equal(receptionistNotifications.status,200)
      assert.ok(receptionistNotifications.body.items.some(item=>item.id===`payment-${pending.body.id}`),'receptionist sees the pending rental transfer')
      assert.ok(receptionistNotifications.body.items.every(item=>!item.ownerOnly),'receptionist never receives owner-only decisions')
      assert.equal((await admin.from('reservation_financials').select('paid_amount').eq('reservation_id',collectionId).single()).data.paid_amount,10)
      assert.equal((await request(session,'/api/gestion/payments','POST',{...transfer,requestKey:randomUUID()})).status,409)
      const anonymousReceipt=await fetch(`${base}/api/reservations/receipt?reservation=${collectionId}&payment=${retries[0].body.id}`)
      assert.equal(anonymousReceipt.status,401)
      assert.equal((await request(session,'/api/gestion/payments','PATCH',{id:pending.body.id,accept:true,reason:'TEST bank account checked'})).status,200)
      assert.equal((await request(session,'/api/gestion/payments','PATCH',{id:pending.body.id,accept:true,reason:'TEST retry verification'})).status,200)
      assert.equal((await request(session,'/api/gestion/payments','PATCH',{id:retries[0].body.id,accept:true,reason:'TEST cannot change cash'})).status,403)
      assert.equal((await request(session,`/api/gestion/payments?audit=${pending.body.id}`)).status,403)
      const ownerAudit=await request(owner,`/api/gestion/payments?audit=${pending.body.id}`)
      assert.equal(ownerAudit.status,200);assert.ok(ownerAudit.body.some(row=>row.action==='BANK_VERIFIED'&&row.after.reason==='TEST bank account checked'))
      const terminal=await request(session,'/api/gestion/payments','POST',{reservationId:collectionId,requestKey:randomUUID(),amountDh:5,method:'terminal',reference:`TEST-TERMINAL-${randomUUID()}`})
      assert.equal(terminal.status,200)
      const concurrent=await Promise.all([1,2].map(()=>request(session,'/api/gestion/payments','POST',{reservationId:collectionId,requestKey:randomUUID(),amountDh:250,method:'cash'})))
      assert.deepEqual(concurrent.map(p=>p.status).sort(),[200,409])
      const paymentList=await request(session,'/api/gestion/payments')
      assert.equal(paymentList.status,200);assert.ok(paymentList.body.find(p=>p.id===pending.body.id)?.hasReceipt)
      const receipt=await fetch(`${base}/api/reservations/receipt?reservation=${collectionId}&payment=${pending.body.id}`,{headers:{cookie:[...session.cookies].map(([name,value])=>`${name}=${value}`).join('; ')}})
      if(receipt.status!==200)assert.fail(`Receipt ${receipt.status}: ${await receipt.text()}`)
      assert.equal(receipt.headers.get('content-type'),'application/pdf')
      const receiptBytes=Buffer.from(await receipt.arrayBuffer());assert.ok(receiptBytes.byteLength>1000)
      await writeFile('tmp/payment-receipt-test.pdf',receiptBytes)
      const holds=await admin.from('reservation_holds').select('released_at').eq('reservation_id',draftSaved.body.id)
      assert.ok(holds.data[0].released_at)
      // Simulate another customer checking out after staff preview.
      const held={...draft,requestKey:randomUUID(),pickupAt:new Date(start+30*86400000).toISOString(),returnAt:new Date(start+33*86400000).toISOString()}
      const heldQuote=await request(session,'/api/gestion/reservations','POST',{...held,preview:true})
      assert.equal((await admin.from('reservation_holds').insert({reservation_id:draftSaved.body.id,vehicle_id:vehicleId,starts_at:held.pickupAt,ends_at:held.returnAt,expires_at:new Date(Date.now()+15*60000).toISOString()}).select()).error?.code,'23505')
      const holdUpdate=await admin.from('reservation_holds').update({released_at:null,starts_at:held.pickupAt,ends_at:held.returnAt,expires_at:new Date(Date.now()+15*60000).toISOString()}).eq('reservation_id',draftSaved.body.id)
      assert.equal(holdUpdate.error,null)
      assert.equal((await request(session,'/api/gestion/reservations','POST',{...held,quote:heldQuote.body.quote})).status,409)
      assert.equal((await request(session,'/api/gestion/reservations','POST',{...input,notes:'Changed payload',quote:preview.body.quote})).status,409)
      // Amend confirmed booking; its own dates must not count as a conflict.
      let current=(await request(session,`/api/gestion/reservations?id=${id}`)).body.current
      const available=await request(session,`/api/gestion/reservations?${new URLSearchParams({id,pickupAt:input.pickupAt,returnAt:input.returnAt})}`)
      assert.equal(available.body.availability[vehicleId],true)
      let change={...input,reservationId:id,expectedUpdatedAt:current.updatedAt,requestKey:randomUUID(),returnAt:new Date(start+4*86400000).toISOString(),reason:'TEST extend before departure'}
      for(const preview of [true,false]){
        const denied=await request(session,'/api/gestion/reservations','PATCH',{...change,requestKey:randomUUID(),vehicleId:randomUUID(),preview})
        assert.equal(denied.status,409)
        assert.match(denied.body.message,/remplacement.*séparément/)
      }
      assert.equal((await request(browserSession(),'/api/gestion/reservations','PATCH',{...change,preview:true})).status,401)
      let review=await request(session,'/api/gestion/reservations','PATCH',{...change,preview:true})
      assert.equal(review.status,200,JSON.stringify(review.body));assert.equal(review.body.newTotalDh,400)
      assert.equal((await request(session,'/api/gestion/reservations','PATCH',{...change,review:{...review.body,newTotalDh:1}})).status,409)
      const changed=await Promise.all([request(session,'/api/gestion/reservations','PATCH',{...change,review:review.body}),request(session,'/api/gestion/reservations','PATCH',{...change,review:review.body})])
      for(const value of changed)assert.equal(value.status,200,JSON.stringify(value.body))
      assert.equal((await admin.from('reservation_amendments').select('request_key').eq('reservation_id',id)).data.length,1)
      assert.equal((await admin.from('reservations').select('status,total_amount').eq('id',id).single()).data.status,'confirmed')
      const changeAudit=await admin.from('audit_logs').select('old_data,new_data,changed_by').eq('record_id',id).eq('action','STAFF_AMEND')
      assert.equal(changeAudit.data.length,1);assert.equal(changeAudit.data[0].changed_by,target)
      assert.equal(changeAudit.data[0].old_data.total_amount,300);assert.equal(changeAudit.data[0].new_data.total_amount,400)
      assert.equal(changeAudit.data[0].new_data.public_token,undefined)
      assert.equal((await request(session,'/api/gestion/reservations','PATCH',{...change,requestKey:randomUUID(),preview:true})).status,409,'stale form rejected')
      current=(await request(session,`/api/gestion/reservations?id=${id}`)).body.current
      change={...change,requestKey:randomUUID(),expectedUpdatedAt:current.updatedAt,returnAt:new Date(start+5*86400000).toISOString()}
      review=await request(session,'/api/gestion/reservations','PATCH',{...change,preview:true})
      // A payment arriving after preview must invalidate that review.
      assert.equal((await request(session,'/api/gestion/data/payments','POST',{reservationId:id,amountDh:350,method:'cash',requestKey:randomUUID()})).status,200)
      assert.equal((await request(session,'/api/gestion/reservations','PATCH',{...change,review:review.body})).status,409)
      review=await request(session,'/api/gestion/reservations','PATCH',{...change,preview:true})
      assert.equal(review.body.paidDh,350)
      assert.equal((await request(session,'/api/gestion/reservations','PATCH',{...change,review:review.body})).status,200)
      assert.equal((await admin.from('payments').select('amount').eq('reservation_id',id)).data[0].amount,350)
      current=(await request(session,`/api/gestion/reservations?id=${id}`)).body.current
      change={...change,requestKey:randomUUID(),expectedUpdatedAt:current.updatedAt,returnAt:input.returnAt}
      review=await request(session,'/api/gestion/reservations','PATCH',{...change,preview:true})
      assert.equal(review.body.refundRequiredDh,50)
      assert.equal((await request(session,'/api/gestion/reservations','PATCH',{...change,review:review.body})).status,409)
      // A new hold acquired after preview prevents an otherwise valid extension.
      change={...change,requestKey:randomUUID(),returnAt:new Date(start+6*86400000).toISOString()}
      review=await request(session,'/api/gestion/reservations','PATCH',{...change,preview:true})
      assert.equal((await admin.from('reservation_holds').update({starts_at:new Date(start+5*86400000).toISOString(),ends_at:new Date(start+7*86400000).toISOString()}).eq('reservation_id',draftSaved.body.id)).error,null)
      assert.equal((await request(session,'/api/gestion/reservations','PATCH',{...change,review:review.body})).status,409)
      assert.equal((await admin.from('reservation_holds').update({released_at:new Date().toISOString()}).eq('reservation_id',draftSaved.body.id)).error,null)
      // Contract preparation races use the same reservation lock and block save.
      const guarded=await admin.rpc('freeze_reservation_contract',{p_id:id,p_token:booking.data.public_token})
      assert.equal(guarded.error,null)
      assert.equal((await request(session,'/api/gestion/reservations','PATCH',{...change,review:review.body})).status,409)
      assert.equal((await request(session,`/api/gestion/reservations?id=${id}`)).status,409)
      const browser=await chromium.launch({channel:'chrome',headless:true})
      try {
        const context=await browser.newContext()
        await context.addCookies([...session.cookies].map(([name,value])=>({name,value,domain:'localhost',path:'/',sameSite:'Lax'})))
        const page=await context.newPage()
        await page.goto(`${base}/gestion/reservations`)
        assert.equal(await page.getByRole('link',{name:'Historique sécurisé',exact:true}).count(),0,'receptionist navigation hides owner history')
        await page.getByRole('button',{name:'Créer une réservation',exact:true}).click()
        await page.getByLabel('Nom complet',{exact:true}).fill('TEST Browser booking')
        await page.getByLabel('Téléphone',{exact:true}).fill('0600000001')
        await page.getByLabel('Départ',{exact:true}).fill(new Date(start+40*86400000).toISOString().slice(0,16))
        await page.getByLabel('Retour',{exact:true}).fill(new Date(start+42*86400000).toISOString().slice(0,16))
        await page.getByText('La durée minimum de location est de 3 jours complets.',{exact:true}).waitFor()
        assert.equal(await page.getByRole('button',{name:'Vérifier le récapitulatif'}).isDisabled(),true)
        const invalidOption=page.locator(`select option[value="${vehicleId}"]`)
        assert.equal(await invalidOption.isDisabled(),false,'invalid dates must not label vehicles unavailable')
        assert.doesNotMatch(await invalidOption.textContent(),/Indisponible/)
        await page.getByLabel('Retour',{exact:true}).fill(new Date(start+43*86400000).toISOString().slice(0,16))
        await page.waitForFunction(id=>Boolean(document.querySelector(`select option[value="${id}"]`)&&!document.querySelector(`select option[value="${id}"]`).disabled),vehicleId)
        await page.getByRole('combobox',{name:/^Véhicule/}).selectOption(vehicleId)
        await page.getByRole('button',{name:'Vérifier le récapitulatif'}).click()
        await page.getByRole('button',{name:'Créer la demande',exact:true}).waitFor()
        await page.getByLabel('Note interne (facultative)').fill('TEST quote invalidation')
        assert.equal(await page.getByRole('button',{name:'Créer la demande',exact:true}).count(),0)
        await page.getByRole('button',{name:'Vérifier le récapitulatif'}).click()
        await page.getByRole('button',{name:'Créer la demande',exact:true}).click()
        await page.getByText(/Réservation BTM-.*créée. Aucun paiement enregistré./).waitFor()
        await page.getByRole('button',{name:'Modifier la réservation',exact:true}).click()
        const editor=page.getByRole('region',{name:'Modifier la réservation',exact:true})
        const bookedVehicle=editor.getByLabel('Véhicule réservé (non modifiable)',{exact:true})
        await bookedVehicle.waitFor()
        assert.equal(await bookedVehicle.evaluate(input=>input.readOnly),true)
        assert.equal(await editor.getByRole('combobox',{name:/Véhicule/}).count(),0)
        await editor.getByLabel('Motif de modification').fill('TEST browser extension')
        await editor.getByLabel('Retour',{exact:true}).fill(new Date(start+44*86400000).toISOString().slice(0,16))
        await page.waitForFunction(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent==='Vérifier les modifications');return b&&!b.disabled})
        await editor.getByRole('button',{name:'Vérifier les modifications',exact:true}).click()
        await editor.getByRole('button',{name:'Enregistrer la modification',exact:true}).waitFor()
        await editor.getByLabel('Motif de modification').fill('TEST changed reason invalidates review')
        assert.equal(await editor.getByRole('button',{name:'Enregistrer la modification',exact:true}).count(),0)
        await editor.getByRole('button',{name:'Vérifier les modifications',exact:true}).click()
        await editor.getByRole('button',{name:'Enregistrer la modification',exact:true}).waitFor()
        await editor.screenshot({path:'tmp/amendment-preview-test.png'})
        await editor.getByRole('button',{name:'Enregistrer la modification',exact:true}).click()
        await page.getByText('Réservation modifiée. Paiements inchangés.',{exact:true}).waitFor()
        await page.goto(`${base}/gestion/paiements`)
        await page.screenshot({path:'tmp/payments-loading-test.png',fullPage:true})
        const collectionForm=page.getByRole('button',{name:'Enregistrer le paiement reçu',exact:true}).locator('xpath=ancestor::form')
        await collectionForm.getByRole('combobox',{name:/^Réservation/}).selectOption(collectionId)
        await collectionForm.getByLabel('Montant (DH)',{exact:true}).fill('1')
        await collectionForm.getByRole('checkbox').check()
        await collectionForm.getByRole('button',{name:'Enregistrer le paiement reçu',exact:true}).click()
        await page.getByText('Paiement enregistré. Le reçu est disponible dans l’historique.',{exact:true}).waitFor()
        await page.locator('.cb-panel').first().screenshot({path:'tmp/payments-receptionist-test.png'})
        const adjustmentForm=page.getByRole('button',{name:'Soumettre au propriétaire',exact:true}).locator('xpath=ancestor::form')
        await adjustmentForm.getByLabel('Paiement encaissé').selectOption(retries[0].body.id)
        await adjustmentForm.getByLabel('Montant (DH)',{exact:true}).fill('1')
        await adjustmentForm.getByLabel('Motif détaillé').fill('TEST correction comptable via navigateur')
        await adjustmentForm.getByLabel('Preuve / référence du constat').fill('TEST-CORRECTION-UI-001')
        await adjustmentForm.getByRole('checkbox').check()
        await adjustmentForm.getByRole('button',{name:'Soumettre au propriétaire',exact:true}).click()
        await page.getByText(/Demande enregistrée.*paiement original reste inchangé/).waitFor()
        const adjustments=await request(session,'/api/gestion/payment-adjustments')
        const browserAdjustment=adjustments.body.find(item=>item.paymentId===retries[0].body.id&&item.reason==='TEST correction comptable via navigateur')
        assert.equal(browserAdjustment.status,'pending')
        assert.equal((await request(session,'/api/gestion/payment-adjustments','POST',{action:'approve',id:browserAdjustment.id,reason:'TEST receptionist denied',confirmed:true})).status,403)
        const ownerNotifications=await request(owner,'/api/gestion/financial-notifications')
        assert.equal(ownerNotifications.status,200)
        assert.ok(ownerNotifications.body.items.some(item=>item.id===`adjustment-${browserAdjustment.id}`&&item.ownerOnly),'owner sees pending correction decision')
        assert.ok(!(await request(session,'/api/gestion/financial-notifications')).body.items.some(item=>item.id===`adjustment-${browserAdjustment.id}`),'receptionist does not see owner correction decision')
        const ownerContext=await browser.newContext()
        await ownerContext.addCookies([...owner.cookies].map(([name,value])=>({name,value,domain:'localhost',path:'/',sameSite:'Lax'})))
        const ownerPage=await ownerContext.newPage()
        await ownerPage.goto(`${base}/gestion/paiements`)
        const transferRow=ownerPage.getByRole('row').filter({hasText:transfer.reference})
        await transferRow.getByRole('button',{name:'Détails',exact:true}).click()
        await ownerPage.getByText(/Motif : TEST bank account checked/).waitFor()
        const bankDate=paymentList.body.find(p=>p.id===pending.body.id).verifiedAt
        const serverDate=new Intl.DateTimeFormat('fr-MA',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Casablanca'}).format(new Date(bankDate))
        assert.equal(paymentList.body.find(p=>p.id===pending.body.id).verifiedLabel,serverDate)
        assert.ok((await ownerPage.getByRole('region',{name:'Détails du paiement',exact:true}).innerText()).includes(`Encaissé le ${serverDate}`),'displayed payment time matches server/PDF despite browser timezone database differences')
        await ownerPage.getByRole('region',{name:'Détails du paiement',exact:true}).screenshot({path:'tmp/payments-owner-audit-test.png'})
        const adjustmentRow=ownerPage.getByRole('row').filter({hasText:browserAdjustment.reservationReference}).filter({hasText:'TEST correction comptable via navigateur'})
        await adjustmentRow.getByRole('button',{name:'Décider',exact:true}).click()
        const adjustmentDecision=ownerPage.getByRole('region',{name:'Décider la correction ou le remboursement',exact:true})
        await adjustmentDecision.getByLabel('Motif de la décision').fill('TEST correction vérifiée par le propriétaire')
        await adjustmentDecision.getByRole('checkbox').check()
        await adjustmentDecision.getByRole('button',{name:'Approuver',exact:true}).click()
        await ownerPage.getByText('Demande approuvée. Une écriture séparée a recalculé le solde.',{exact:true}).waitFor()
        assert.ok(!(await request(owner,'/api/gestion/financial-notifications')).body.items.some(item=>item.id===`adjustment-${browserAdjustment.id}`),'resolved correction leaves the alert feed')
        assert.equal((await admin.from('payments').select('amount,status').eq('id',retries[0].body.id).single()).data.amount,10,'original payment remains unchanged after browser approval')
        assert.equal((await admin.from('payments').select('id').eq('reservation_id',collectionId).eq('direction','refund').eq('amount',1)).data.length,1,'approval creates one separate correction row')
        await adjustmentRow.screenshot({path:'tmp/payment-adjustment-approved-test.png'})
        await ownerPage.getByRole('link',{name:'Historique sécurisé',exact:true}).click()
        await ownerPage.getByRole('heading',{name:'Historique sécurisé',exact:true}).waitFor()
        await ownerPage.getByLabel('Dossier (référence complète)').fill(booking.data.booking_reference)
        await ownerPage.getByRole('button',{name:'Afficher l’historique',exact:true}).click()
        const creationRow=ownerPage.getByRole('row').filter({hasText:'Réservation créée par le personnel'}).first()
        await creationRow.getByRole('button',{name:'Détails',exact:true}).click()
        const auditDetail=ownerPage.getByRole('region',{name:'Détails de l’opération',exact:true})
        await auditDetail.getByText('TEST Receptionist',{exact:false}).waitFor()
        assert.doesNotMatch(await auditDetail.innerText(),/public_token|checkout_payment_key|staff_creation_request/)
        await auditDetail.screenshot({path:'tmp/owner-history-test.png'})
      } finally {await browser.close()}
    })

    await t.test('franchise assurance stays separate, blocks handover and requires owner approval for deductions',async()=>{
      const vehicleId=randomUUID()
      assert.equal((await admin.from('vehicles').insert({id:vehicleId,slug:`guarantee-${vehicleId}`,brand:'TEST',model:'Guarantee',registration_number:`GUAR-${vehicleId}`,category:'SUV',transmission:'manual',fuel:'diesel',seats:5,daily_rate:100,security_deposit:1000,status:'active'})).error,null)
      const session=browserSession()
      assert.equal((await request(session,'/api/gestion/login','POST',{email,password})).status,200)
      const start=Date.now()+50*86400000
      const input={requestKey:randomUUID(),vehicleId,channel:'phone',initialStatus:'confirmed',customerId:'',customer:{name:'TEST Guarantee Client',phone:'0600000000',email:''},pickupAt:new Date(start).toISOString(),returnAt:new Date(start+3*86400000).toISOString(),pickupLocation:'agency',returnLocation:'agency',deliveryAddress:'',flightNumber:'',paymentMode:'deposit',notes:'TEST guarantee',optionIds:[]}
      const quote=await request(session,'/api/gestion/reservations','POST',{...input,preview:true})
      const saved=await request(session,'/api/gestion/reservations','POST',{...input,quote:quote.body.quote})
      assert.equal(saved.status,201,JSON.stringify(saved.body))
      const id=saved.body.id,path=`/api/gestion/franchise-assurance?reservation=${id}`
      assert.equal((await request(browserSession(),path)).status,401)
      assert.equal((await request(session,`/api/gestion/data/vehicles/${vehicleId}`,'PATCH',{securityDepositDh:1})).status,403)
      assert.equal((await request(owner,`/api/gestion/data/vehicles/${vehicleId}`,'PATCH',{securityDepositDh:1200})).status,200)
      assert.equal((await request(session,path)).body.requiredDh,1000,'agreed amount is frozen')
      const cash={reservationId:id,requestKey:randomUUID(),action:'collect',amountDh:400,method:'cash',reason:'TEST cash actually received',reference:'',evidence:''}
      const retries=await Promise.all([request(session,'/api/gestion/franchise-assurance','POST',cash),request(session,'/api/gestion/franchise-assurance','POST',cash)])
      assert.equal(retries[0].status,200,JSON.stringify(retries[0].body));assert.equal(retries[1].status,200);assert.equal(retries[0].body.id,retries[1].body.id)
      assert.equal((await request(session,'/api/gestion/franchise-assurance','POST',{...cash,amountDh:401})).status,409)
      const browser=await chromium.launch({headless:true,channel:'chrome'})
      let transferId
      try{
        const context=await browser.newContext()
        await context.addCookies([...session.cookies].map(([name,value])=>({name,value,domain:'localhost',path:'/',sameSite:'Lax'})))
        const page=await context.newPage();await page.goto(`${base}/gestion/paiements`)
        await page.getByRole('combobox',{name:/^Dossier franchise assurance/}).selectOption(id)
        const panel=page.getByRole('region',{name:'Franchise assurance',exact:true})
        await panel.getByLabel('Montant franchise assurance (DH)',{exact:true}).fill('600')
        await panel.getByRole('combobox',{name:/^Mode franchise assurance/}).selectOption('transfer')
        await panel.getByLabel('Référence franchise assurance',{exact:true}).fill(`TEST-GUARANTEE-${id}`)
        await panel.getByLabel('Motif franchise assurance',{exact:true}).fill('TEST transfer announced')
        await panel.getByRole('checkbox').check()
        await panel.getByRole('button',{name:'Enregistrer la réception',exact:true}).click()
        await panel.getByRole('button',{name:'Vérifier',exact:true}).waitFor()
        assert.equal((await request(session,`/api/gestion/data/reservations/${id}`,'PATCH',{status:'active'})).status,409)
        const ledger=await request(session,path);transferId=ledger.body.entries.find(e=>e.status==='pending').id
        assert.equal(ledger.body.heldDh,400);assert.equal(ledger.body.audit.length,0)
        await panel.getByRole('button',{name:'Vérifier',exact:true}).click()
        await panel.getByLabel('Motif franchise assurance',{exact:true}).fill('TEST bank receipt independently verified')
        await panel.getByRole('checkbox').check()
        await panel.getByRole('button',{name:'Confirmer la réception bancaire',exact:true}).click()
        await panel.getByText('Reçue',{exact:true}).waitFor()
        await panel.screenshot({path:'tmp/franchise-assurance-staff-test.png'})
      }finally{await browser.close()}
      const cookies=[...session.cookies].map(([name,value])=>`${name}=${value}`).join('; ')
      const receiptUrl=`${base}/api/reservations/receipt?reservation=${id}&guarantee=${transferId}`
      assert.equal((await fetch(receiptUrl)).status,401)
      const receipt=await fetch(receiptUrl,{headers:{cookie:cookies}})
      assert.equal(receipt.status,200);assert.equal(receipt.headers.get('content-type'),'application/pdf')
      await writeFile('tmp/franchise-assurance-receipt-test.pdf',Buffer.from(await receipt.arrayBuffer()))
      await prepareIntegrityDocuments(owner,session,id)
      const unpaidHandover=await request(session,`/api/gestion/data/reservations/${id}`,'PATCH',{status:'active'})
      assert.equal(unpaidHandover.status,409);assert.match(unpaidHandover.body.message,/solde de location/)
      const rentTransfer=await request(session,'/api/gestion/payments','POST',{reservationId:id,requestKey:randomUUID(),amountDh:300,method:'transfer',reference:`TEST-HANDOVER-RENT-${id}`})
      assert.equal(rentTransfer.status,200)
      const pendingHandover=await request(session,`/api/gestion/data/reservations/${id}`,'PATCH',{status:'active'})
      assert.equal(pendingHandover.status,409);assert.match(pendingHandover.body.message,/virement en attente/)
      assert.equal((await request(session,'/api/gestion/payments','PATCH',{id:rentTransfer.body.id,accept:true,reason:'TEST full rent received and bank verified'})).status,200)
      assert.equal((await request(session,`/api/gestion/data/reservations/${id}`,'PATCH',{status:'active'})).status,200)
      assert.equal((await request(session,'/api/gestion/franchise-assurance','POST',{...cash,requestKey:randomUUID(),action:'return',amountDh:1000})).status,409)
      assert.equal((await request(session,`/api/gestion/data/reservations/${id}`,'PATCH',{status:'completed'})).status,200)
      const deduction=await request(session,'/api/gestion/franchise-assurance','POST',{...cash,requestKey:randomUUID(),action:'request_deduction',amountDh:100,evidence:'TEST inspection report and repair quote'})
      assert.equal(deduction.status,200,JSON.stringify(deduction.body))
      const decision={...cash,requestKey:randomUUID(),action:'approve_deduction',targetId:deduction.body.id}
      assert.equal((await request(session,'/api/gestion/franchise-assurance','POST',decision)).status,403)
      assert.equal((await request(owner,'/api/gestion/franchise-assurance','POST',decision)).status,200)
      assert.equal((await request(owner,'/api/gestion/franchise-assurance','POST',decision)).status,200)
      const returned=await Promise.all([1,2].map(()=>request(session,'/api/gestion/franchise-assurance','POST',{...cash,requestKey:randomUUID(),action:'return',amountDh:900})))
      assert.deepEqual(returned.map(r=>r.status).sort(),[200,409],'concurrent return cannot spend funds twice')
      const totals=(await request(owner,path)).body
      assert.equal(totals.heldDh,0);assert.equal(totals.returnedDh,900);assert.equal(totals.deductedDh,100)
      assert.ok(totals.audit.some(a=>a.actor==='TEST Receptionist'))
      assert.ok(totals.audit.some(a=>a.actor==='TEST Team Owner'))
      assert.equal((await admin.from('reservation_financials').select('paid_amount').eq('reservation_id',id).single()).data.paid_amount,300,'guarantee returns do not refund rent')
    })

    await t.test('active account recovery changes the password and preserves staff permissions', async () => {
      const reset = await request(owner, accountPath, 'PATCH', { action: 'reset_access' })
      assert.equal(reset.status, 200)
      const recovered = browserSession()
      await verifyLink(recovered, reset.body.setupUrl)
      const newPassword = `Recovered-${randomUUID()}!`
      assert.equal((await request(recovered, '/api/gestion/team/activate', 'POST', {
        password: newPassword,
      })).status, 200)
      assert.equal((await request(browserSession(), '/api/gestion/login', 'POST', {
        email, password: newPassword,
      })).status, 200)
    })

    await t.test('revoked invitation can be renewed and activated', async () => {
      const invitation = await request(owner, '/api/gestion/team/invitations', 'POST', {
        name: 'TEST Renewed', email: `team-renew-${randomUUID()}@example.test`,
      })
      assert.equal(invitation.status, 201)
      const path = `/api/gestion/team/accounts/${invitation.body.accountId}`
      assert.equal((await request(owner, path, 'PATCH', { action: 'revoke_invitation', reason: 'TEST revoke' })).status, 200)
      const renewed = await request(owner, path, 'PATCH', { action: 'renew_invitation' })
      assert.equal(renewed.status, 200)
      const session = browserSession()
      await verifyLink(session, renewed.body.setupUrl)
      assert.equal((await request(session, '/api/gestion/team/activate', 'POST', { password })).status, 200)
    })

    await t.test('expired setup cannot activate or change the password', async () => {
      const invitation = await request(owner, '/api/gestion/team/invitations', 'POST', {
        name: 'TEST Expired', email: `team-expired-${randomUUID()}@example.test`,
      })
      assert.equal(invitation.status, 201)
      const session = browserSession()
      await verifyLink(session, invitation.body.setupUrl)
      assert.equal((await admin.from('staff_invitations').update({
        created_at: new Date(Date.now() - 7_200_000).toISOString(),
        expires_at: new Date(Date.now() - 3_600_000).toISOString(),
      }).eq('auth_user_id', invitation.body.accountId)).error, null)
      const result = await request(session, '/api/gestion/team/activate', 'POST', { password })
      assert.equal(result.status, 403)
      const user = await admin.auth.admin.getUserById(invitation.body.accountId)
      assert.equal(user.data.user.last_sign_in_at != null, true)
      const profile = await admin.from('profiles').select('is_active').eq('id', invitation.body.accountId).single()
      assert.equal(profile.data.is_active, false)
      const login = await session.auth.auth.signInWithPassword({ email: user.data.user.email, password })
      assert.ok(login.error, 'failed setup did not save the proposed password')
    })

    await t.test('browser completes setup without redirecting or signing the invitee out', async () => {
      const invitation = await request(owner, '/api/gestion/team/invitations', 'POST', {
        name: 'TEST Browser Receptionist', email: `team-browser-${randomUUID()}@example.test`,
      })
      assert.equal(invitation.status, 201)
      const browser = await chromium.launch({ channel: 'chrome', headless: true })
      try {
        const context = await browser.newContext()
        const page = await context.newPage()
        const sessionChecks = []
        page.on('request', value => {
          if (value.url().endsWith('/api/gestion/session')) sessionChecks.push(value.url())
        })
        // Follow the actual one-time verification link with no session cookies.
        await page.goto(invitation.body.setupUrl)
        await page.getByRole('button', { name: 'Activer mon compte' }).waitFor()
        await page.waitForFunction(() => !document.querySelector('button[type="submit"]').disabled)
        assert.equal(new URL(page.url()).pathname, '/gestion/activation')
        assert.equal(new URL(page.url()).hash, '', 'callback tokens are removed')
        assert.equal(sessionChecks.length, 0, 'shell does not sign out the inactive invitee')
        await page.getByLabel('Nouveau mot de passe', { exact: true }).fill(password)
        await page.getByLabel('Confirmer le mot de passe', { exact: true }).fill(password)
        await page.getByRole('button', { name: 'Activer mon compte' }).click()
        await page.waitForURL(`${base}/gestion`)
        await page.getByRole('navigation', { name: 'Navigation de gestion' }).waitFor()
        assert.equal(await page.getByRole('link', { name: 'Équipe', exact: true }).count(), 0)
        assert.equal(await page.getByRole('link', { name: 'Contenu du site', exact: true }).count(), 0)
        assert.equal(await page.getByRole('link', { name: 'Réservations', exact: true }).count(), 1)
        const recovery = await request(owner, `/api/gestion/team/accounts/${invitation.body.accountId}`, 'PATCH', { action: 'reset_access' })
        assert.equal(recovery.status, 200)
        await page.goto(recovery.body.setupUrl)
        await page.waitForFunction(() => !document.querySelector('button[type="submit"]').disabled)
        const recoveredPassword = `Recovered-${randomUUID()}!`
        await page.getByLabel('Nouveau mot de passe', { exact: true }).fill(recoveredPassword)
        await page.getByLabel('Confirmer le mot de passe', { exact: true }).fill(recoveredPassword)
        await page.getByRole('button', { name: 'Activer mon compte' }).click()
        await page.waitForURL(`${base}/gestion`)
        // A provider error must not reuse the currently authenticated session.
        await page.goto(`${base}/gestion/activation#error=access_denied&error_code=otp_expired`)
        await page.getByText('Ce lien est invalide ou a expiré. Demandez un nouveau lien au propriétaire.').waitFor()
        assert.equal(await page.getByRole('button', { name: 'Activer mon compte' }).isDisabled(), true)
        assert.equal(new URL(page.url()).hash, '')
      } finally { await browser.close() }
    })

    const audits = await admin.from('audit_logs').select('action, changed_by').eq('record_id', target)
    assert.equal(audits.error, null)
    for (const action of ['SUSPEND', 'REACTIVATE', 'ACCESS_RESET_LINK_CREATED']) {
      assert.ok(audits.data.some(row => row.action === action && row.changed_by === ownerId), action)
    }
  } finally {
    if (server.exitCode === null) {
      const closed = once(server, 'exit')
      if (process.platform === 'win32') {
        execFileSync('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' })
      } else server.kill()
      await closed
    }
  }
})
