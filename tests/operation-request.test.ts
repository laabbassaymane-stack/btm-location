import assert from 'node:assert/strict'
import test from 'node:test'
import {commitOperation, operationRequest, OperationRequestError} from '../lib/operation-request'

test('operation requests preserve server validation and never retry a rejected write', async () => {
  let calls = 0
  const original = globalThis.fetch
  globalThis.fetch = async () => { calls++; return Response.json({message: 'Pending extension'}, {status: 409}) }
  try {
    await assert.rejects(operationRequest('/fixture', {method: 'PUT'}), error => error instanceof OperationRequestError && !error.uncertain && error.message === 'Pending extension')
    assert.equal(calls, 1)
  } finally { globalThis.fetch = original }
})

test('deadline bounds a hung write, marks its result uncertain, aborts and does not retry', async () => {
  let calls = 0
  let signal: AbortSignal | undefined
  const original = globalThis.fetch
  globalThis.fetch = async (_, init) => { calls++; signal = init?.signal as AbortSignal; return new Promise<Response>(() => {}) }
  try {
    await assert.rejects(operationRequest('/fixture', {method: 'PUT'}, 15), error => error instanceof OperationRequestError && error.uncertain && error.message.includes('Aucun renvoi automatique'))
    assert.equal(signal?.aborted, true); assert.equal(calls, 1)
  } finally { globalThis.fetch = original }
})

test('deadline also bounds response-body stalls and distinguishes reads from mutations', async () => {
  const original = globalThis.fetch
  globalThis.fetch = async () => ({ok: true, json: () => new Promise(() => {})}) as Response
  try {
    await assert.rejects(operationRequest('/fixture', undefined, 15), error => error instanceof OperationRequestError && !error.uncertain && error.message.includes('Actualiser'))
  } finally { globalThis.fetch = original }
})

test('network failures and malformed successful write responses do not falsely confirm writes', async () => {
  const original = globalThis.fetch
  try {
    globalThis.fetch = async () => { throw new TypeError('private transport details') }
    await assert.rejects(operationRequest('/fixture', {method: 'POST'}), error => error instanceof OperationRequestError && error.uncertain && !error.message.includes('private'))
    globalThis.fetch = async () => new Response('not json', {status: 200})
    await assert.rejects(operationRequest('/fixture', {method: 'PUT'}), error => error instanceof OperationRequestError && error.uncertain)
    globalThis.fetch = async () => Response.json(null)
    await assert.rejects(operationRequest('/fixture', {method: 'PUT'}), error => error instanceof OperationRequestError && error.uncertain)
  } finally { globalThis.fetch = original }
})

test('successful response preserves no-store and caller abort signals', async () => {
  const original = globalThis.fetch
  const caller = new AbortController()
  globalThis.fetch = async (_, init) => {
    assert.equal(init?.cache, 'no-store')
    caller.abort()
    assert.equal(init?.signal?.aborted, true)
    return Response.json({record: {id: 'fixture', revision: 5}})
  }
  try { assert.deepEqual(await operationRequest('/fixture', {signal: caller.signal}), {record: {id: 'fixture', revision: 5}}) }
  finally { globalThis.fetch = original }
})

test('confirmed save is delivered before list refresh; refresh failure never resubmits it', async () => {
  const events: string[] = []
  const result = await commitOperation(async () => { events.push('write'); return {revision: 5} }, record => {
    events.push('saved'); assert.equal(record.revision, 5)
  }, async () => { events.push('refresh'); throw new Error('offline') })
  assert.deepEqual(events, ['write', 'saved', 'refresh'])
  assert.equal(result.refreshFailed, true); assert.equal(result.record.revision, 5)
})

test('unconfirmed save never invokes confirmation or refresh callbacks', async () => {
  await assert.rejects(commitOperation(async () => { throw new OperationRequestError('unconfirmed', true) }, () => assert.fail('false confirmation'), async () => assert.fail('must not replay')), /unconfirmed/)
  assert.deepEqual(await commitOperation(async () => 5, () => {}, async () => {}), {record: 5, refreshFailed: false})
})
