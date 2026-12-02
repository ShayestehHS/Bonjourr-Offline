import { assert, assertEquals } from '@std/assert'

interface Message {
    id?: number
    method?: string
    sessionId?: string
    result?: unknown
    error?: { message: string }
    params?: {
        sessionId: string
        targetInfo: { targetId: string }
        request?: { url: string }
        url?: string
    }
}

async function waitFor<T>(description: string, probe: () => T | Promise<T>): Promise<NonNullable<T>> {
    const deadline = Date.now() + 10_000
    while (Date.now() < deadline) {
        const result = await probe()
        if (result) return result
        const delay = Promise.withResolvers<void>()
        setTimeout(delay.resolve, 100)
        await delay.promise
    }
    throw new Error(`Timed out waiting for ${description}`)
}

async function terminateBrowser(browser: Deno.ChildProcess): Promise<void> {
    try {
        browser.kill('SIGTERM')
    } catch (error) {
        if (!(error instanceof Deno.errors.NotFound)) throw error
    }
    await browser.status
}

const extension = await Deno.realPath('release/chrome')
const profile = await Deno.makeTempDir({ prefix: 'bonjourr-chrome-smoke-' })
const browser = new Deno.Command(Deno.args[0] ?? 'chromium', {
    args: [
        '--headless',
        '--no-first-run',
        '--disable-background-networking',
        '--proxy-server=http://127.0.0.1:1',
        '--proxy-bypass-list=<-loopback>',
        `--user-data-dir=${profile}`,
        `--disable-extensions-except=${extension}`,
        `--load-extension=${extension}`,
        '--remote-debugging-port=0',
        'about:blank',
    ],
}).spawn()

let browserClosed = false
try {
    const endpoint = await waitFor('Chrome debugging endpoint', () =>
        Deno.readTextFile(`${profile}/DevToolsActivePort`).catch((error: unknown) => {
            if (!(error instanceof Deno.errors.NotFound)) throw error
            return undefined
        }))
    const [port, path] = endpoint.trim().split('\n')
    const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`)
    const opened = Promise.withResolvers<void>()
    socket.onopen = () => opened.resolve()
    socket.onerror = () => opened.reject(new Error('Could not connect to Chrome DevTools'))
    await opened.promise

    const pending = new Map<number, PromiseWithResolvers<unknown>>()
    const attached = new Map<string, string>()
    const outbound = new Set<string>()
    let attachError: unknown
    let nextId = 0

    const cdp = <T>(method: string, params?: object, sessionId?: string): Promise<T> => {
        const id = ++nextId
        const reply = Promise.withResolvers<unknown>()
        pending.set(id, reply)
        socket.send(JSON.stringify({ id, method, params, sessionId }))
        return reply.promise as Promise<T>
    }

    socket.onmessage = (event: MessageEvent<string>): void => {
        const { id, method, params, result, error } = JSON.parse(event.data) as Message
        if (id !== undefined) {
            const reply = pending.get(id)
            if (error) reply?.reject(new Error(error.message))
            else reply?.resolve(result)
            pending.delete(id)
        }
        if (method === 'Target.attachedToTarget' && params) {
            const { sessionId, targetInfo } = params
            cdp('Network.enable', {}, sessionId)
                .then(() => cdp('Runtime.runIfWaitingForDebugger', {}, sessionId))
                .then(() => attached.set(targetInfo.targetId, sessionId))
                .catch((error: unknown) => attachError = error)
        }
        if (method === 'Network.requestWillBeSent' || method === 'Network.webSocketCreated') {
            const url = params?.request?.url ?? params?.url
            if (url && /^(https?|wss?):/i.test(url)) outbound.add(url)
        }
    }
    socket.onclose = (): void => {
        for (const reply of pending.values()) reply.reject(new Error('Chrome DevTools disconnected'))
    }

    await cdp('Target.setAutoAttach', {
        autoAttach: true,
        waitForDebuggerOnStart: true,
        flatten: true,
        filter: [{ type: 'page' }, { type: 'service_worker' }],
    })

    const evaluate = async <T>(sessionId: string, expression: string): Promise<T> => {
        const response = await cdp<{ result: { value: T }; exceptionDetails?: unknown }>('Runtime.evaluate', {
            expression,
            awaitPromise: true,
            returnByValue: true,
        }, sessionId)
        assert(!response.exceptionDetails, `Chrome evaluation failed: ${JSON.stringify(response.exceptionDetails)}`)
        return response.result.value
    }

    const openSettings = async (): Promise<string> => {
        const { targetId } = await cdp<{ targetId: string }>('Target.createTarget', { url: 'chrome://newtab/' })
        const sessionId = await waitFor('new tab DevTools session', () => {
            if (attachError) throw attachError
            return attached.get(targetId)
        })
        await waitFor('extension new tab and initialized settings', () =>
            evaluate<boolean>(sessionId, `(() => {
                if (location.protocol !== 'chrome-extension:' || !chrome.runtime?.id) return false
                if (!document.body || document.body.classList.contains('init')) return false
                const settings = document.getElementById('settings')
                if (!settings?.classList.contains('shown')) {
                    const gear = document.querySelector('#show-settings button')
                    gear?.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }))
                    gear?.click()
                }
                return settings?.classList.contains('shown') && !settings.classList.contains('init')
            })()`).catch(() => false))
        return sessionId
    }

    const page = await openSettings()
    const manifest = await evaluate<chrome.runtime.ManifestV3>(page, 'chrome.runtime.getManifest()')
    const name = manifest.name === '__MSG_extensionName__'
        ? await evaluate<string>(page, 'chrome.i18n.getMessage("extensionName")')
        : manifest.name
    assertEquals(name, 'Bonjourr Offline')
    assertEquals(manifest.manifest_version, 3)
    assertEquals(manifest.host_permissions ?? [], [])
    assertEquals(manifest.optional_host_permissions ?? [], [])
    const connectSrc = manifest.content_security_policy?.extension_pages?.match(/(?:^|;\s*)connect-src\s+([^;]+)/)
    assertEquals(connectSrc?.[1]?.trim(), "'self'")
    assert(await evaluate<boolean>(page, 'chrome.permissions.contains({ permissions: ["storage"] })'))
    for (const permission of ['bookmarks', 'topSites', 'search'] as const) {
        assert(manifest.optional_permissions?.includes(permission), `Missing optional permission: ${permission}`)
    }
    await evaluate(page, `(() => {
        const theme = document.getElementById('i_dark')
        theme.value = 'disable'
        theme.dispatchEvent(new Event('change', { bubbles: true }))
    })()`)
    await waitFor('theme saved in Chrome local storage', () =>
        evaluate<boolean>(
            page,
            `chrome.storage.local.get('settings:dark').then((data) => data['settings:dark'] === 'disable')`,
        ))
    assertEquals(await evaluate(await openSettings(), `document.getElementById('i_dark').value`), 'disable')
    assert(!attachError, `Chrome DevTools attachment failed: ${attachError}`)
    assertEquals([...outbound], [], 'Extension attempted external HTTP(S) or WebSocket requests')
    console.log('Chrome smoke passed: new tab, permissions, local settings persistence and no external requests')
    await cdp('Browser.close')
    await browser.status
    browserClosed = true
} finally {
    if (!browserClosed) await terminateBrowser(browser)
    await Deno.remove(profile, { recursive: true })
}
