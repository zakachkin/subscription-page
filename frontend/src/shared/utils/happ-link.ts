import { createHappCryptoLink } from '@kastov/cryptohapp'

const HAPP_CRYPT5_TIMEOUT_MS = 5000

export async function createHappLink(apiUrl: string, url: string): Promise<string> {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), HAPP_CRYPT5_TIMEOUT_MS)

    try {
        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url }),
            signal: controller.signal
        })

        if (!response.ok) {
            throw new Error(`Happ crypt5 proxy responded with ${response.status}`)
        }

        const data: unknown = await response.json()

        if (data && typeof data === 'object') {
            const link = (data as Record<string, unknown>).link

            if (
                typeof link === 'string' &&
                link.startsWith('happ://crypt5/') &&
                link.length > 'happ://crypt5/'.length
            ) {
                return link
            }
        }

        throw new Error('Happ crypt5 proxy returned an invalid link')
    } catch {
        // If crypt5 is unavailable, encrypt the same URL locally using crypt4.
    } finally {
        clearTimeout(timeout)
    }

    const link = createHappCryptoLink(url, 'v4', true)

    if (
        typeof link === 'string' &&
        link.startsWith('happ://crypt4/') &&
        link.length > 'happ://crypt4/'.length
    ) {
        return link
    }

    throw new Error('Failed to create Happ crypt5 or crypt4 link')
}
