import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'
import { chromium } from '@playwright/test'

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
      assert.equal((await request(receptionist, accountPath, 'PATCH', { action: 'suspend', reason: 'TEST' })).status, 403)
    })

    await t.test('suspension blocks an existing session and reactivation restores login', async () => {
      assert.equal((await request(owner, `/api/gestion/team/accounts/${ownerId}`, 'PATCH', {
        action: 'suspend', reason: 'TEST self disable',
      })).status, 400)
      assert.equal((await request(owner, accountPath, 'PATCH', {
        action: 'suspend', reason: 'TEST suspension',
      })).status, 200)
      assert.equal((await request(receptionist, '/api/gestion/data/vehicles')).status, 403)
      assert.equal((await request(owner, accountPath, 'PATCH', { action: 'reset_access' })).status, 409)
      assert.equal((await request(owner, accountPath, 'PATCH', { action: 'reactivate' })).status, 200)
      assert.equal((await request(browserSession(), '/api/gestion/login', 'POST', {
        email, password,
      })).status, 200)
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
