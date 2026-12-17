import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decryptLink } from '@incy/link-encoder/sync'

import { TemplateEngine } from '../src/shared/utils/template-engine.ts'

const meta = {
    subscriptionUrl: 'https://sub.example.com/v3/test-token',
    username: 'test-user'
}

test('generates a valid INCY Crypt1 link for the current subscription', () => {
    const link = TemplateEngine.formatWithMetaInfo('{{INCY_CRYPT1_LINK}}', meta)
    assert.match(link, /^incy:\/\/crypt1\/[A-Za-z0-9_-]+$/)
    assert.equal(decryptLink(link).url, meta.subscriptionUrl)
})

test('retains existing raw subscription and username placeholders', () => {
    assert.equal(
        TemplateEngine.formatWithMetaInfo('{{SUBSCRIPTION_LINK}}', meta),
        meta.subscriptionUrl
    )
    assert.equal(TemplateEngine.formatWithMetaInfo('{{USERNAME}}', meta), meta.username)
})

test('retains Happ Crypt3 and Crypt4 template support', () => {
    assert.match(TemplateEngine.formatWithMetaInfo('{{HAPP_CRYPT3_LINK}}', meta), /^happ:\/\/crypt3\//)
    assert.match(TemplateEngine.formatWithMetaInfo('{{HAPP_CRYPT4_LINK}}', meta), /^happ:\/\/crypt4\//)
})

test('retains unknown placeholders without invoking encryption', () => {
    assert.equal(
        TemplateEngine.formatWithMetaInfo('{{UNKNOWN}}', { username: '', subscriptionUrl: '' }),
        '{{UNKNOWN}}'
    )
})
