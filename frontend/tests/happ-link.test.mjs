import assert from 'node:assert/strict'
import { mock, test } from 'node:test'

const apiUrl = 'https://example.com/sub/example/happ-crypt5'
const subscriptionUrl = 'https://example.com/sub/example'
const crypt5 = 'happ://crypt5/encrypted'
const crypt4 = 'happ://crypt4/encrypted'

const encrypt = mock.fn(() => crypt4)
mock.module('@kastov/cryptohapp', {
    namedExports: { createHappCryptoLink: encrypt }
})
const { createHappLink } = await import('../src/shared/utils/happ-link.ts')

test('uses crypt5 when the API returns a valid link', async (t) => {
    const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ link: crypt5 }))
    encrypt.mock.resetCalls()

    assert.equal(await createHappLink(apiUrl, subscriptionUrl), crypt5)
    assert.equal(encrypt.mock.callCount(), 0)
    const [url, options] = fetch.mock.calls[0].arguments
    assert.equal(url, apiUrl)
    assert.equal(options.method, 'POST')
    assert.deepEqual(JSON.parse(options.body), { url: subscriptionUrl })
})

const failures = [
    ['network failure', async () => { throw new TypeError('Network error') }],
    ['HTTP error', async () => new Response(null, { status: 503 })],
    ['invalid JSON', async () => new Response('not json')],
    ['invalid link', async () => Response.json({ link: 'https://example.com' })],
    ['empty crypt5 payload', async () => Response.json({ link: 'happ://crypt5/' })]
]

for (const [name, fetch] of failures) {
    test(`falls back to crypt4 on ${name}`, async (t) => {
        t.mock.method(globalThis, 'fetch', fetch)
        encrypt.mock.resetCalls()

        assert.equal(await createHappLink(apiUrl, subscriptionUrl), crypt4)
        assert.deepEqual(encrypt.mock.calls[0].arguments, [subscriptionUrl, 'v4', true])
        assert.equal(encrypt.mock.callCount(), 1)
    })
}

test('falls back to crypt4 when the API times out', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    t.mock.method(globalThis, 'fetch', async (_, { signal }) => {
        return new Promise((_, reject) => {
            signal.addEventListener('abort', () => reject(signal.reason), { once: true })
        })
    })
    encrypt.mock.resetCalls()

    const pending = createHappLink(apiUrl, subscriptionUrl)
    t.mock.timers.tick(5000)

    assert.equal(await pending, crypt4)
    assert.deepEqual(encrypt.mock.calls[0].arguments, [subscriptionUrl, 'v4', true])
})

test('reports an error if local crypt4 encryption also fails', async (t) => {
    t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 502 }))
    encrypt.mock.mockImplementationOnce(() => null)

    await assert.rejects(createHappLink(apiUrl, subscriptionUrl), /Failed to create Happ/)
})
