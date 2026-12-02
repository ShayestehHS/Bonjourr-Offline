import { LOCAL_DEFAULT, SYNC_DEFAULT } from './defaults.ts'
import { deepEqual } from './dependencies/deepequal.ts'

import type { Local } from '../types/local.ts'
import type { Sync } from '../types/sync.ts'

const SETTINGS_PREFIX = 'settings:'
const STORAGE_LOCK = 'bonjourr-storage'
const legacyLocalKeys = [
    'syncStorage', 'syncType', 'gistId', 'gistToken', 'distantUrl', 'pastebinToken',
    'fonts', 'fontface', 'operaExplained', 'lastWeather', 'backgroundCollections', 'backgroundUrls',
]
const pageKeys = [
    'bonjourr', 'backgroundPreloading', 'lastBackgroundFreq', 'lastActiveTab', 'hasUpdated',
    'reviewCounter', 'choseStoragePersistence', 'update-archive', 'potato', 'lastPotatoCheck',
]

export const storage = {
    sync: {
        get: settingsGet,
        set: settingsSet,
        remove: settingsRemove,
        clear: settingsClear,
    },
    local: {
        get: localGet,
        set: (data: Partial<Local>) => navigator.locks.request(STORAGE_LOCK, () => chrome.storage.local.set(data)),
        remove: (key: keyof Local) => navigator.locks.request(STORAGE_LOCK, () => chrome.storage.local.remove<Local>(key)),
    },
    init,
    clearall,
}

async function settingsGet(key?: string | string[]): Promise<Sync> {
    const keys = typeof key === 'string' ? [key] : key
    const data = await chrome.storage.local.get(keys?.map((name) => SETTINGS_PREFIX + name))
    return readSettings(data)
}

function settingsSet(data: Partial<Sync>): Promise<void> {
    return navigator.locks.request(STORAGE_LOCK, () => chrome.storage.local.set(encodeSettings(data)))
}

function settingsRemove(key: string): Promise<void> {
    return navigator.locks.request(STORAGE_LOCK, () => chrome.storage.local.remove(SETTINGS_PREFIX + key))
}

function settingsClear(): Promise<void> {
    return navigator.locks.request(STORAGE_LOCK, async () => {
        const data = await chrome.storage.local.get()
        const keys = Object.keys(data).filter((key) => key.startsWith(SETTINGS_PREFIX))
        await chrome.storage.local.remove(keys)
    })
}

async function localGet(keys?: keyof Local | (keyof Local)[]): Promise<Local> {
    const data = await chrome.storage.local.get(keys)
    return readLocal(data)
}

async function init(): Promise<{ sync: Sync; local: Local }> {
    const data = await navigator.locks.request(STORAGE_LOCK, async () => {
        const data = await chrome.storage.local.get()
        const legacy = data.syncStorage as Partial<Sync> | undefined

        if (legacy) {
            // Preserve settings saved by older installations in the device-only mode.
            const missing = Object.fromEntries(
                Object.entries(encodeSettings(legacy)).filter(([key]) => !Object.hasOwn(data, key)),
            )
            await chrome.storage.local.set(missing)
            await chrome.storage.local.remove('syncStorage')
            Object.assign(data, missing)
        }

        return data
    })
    return { sync: readSettings(data), local: readLocal(data) }
}

async function clearall(): Promise<void> {
    await navigator.locks.request(STORAGE_LOCK, async () => {
        const data = await chrome.storage.local.get()
        const keys = Object.keys(data).filter((key) =>
            key.startsWith(SETTINGS_PREFIX) || isLocalKey(key) || legacyLocalKeys.includes(key)
        )
        await chrome.storage.local.remove(keys)
        await caches.delete('local-files')

        for (const key of pageKeys) {
            localStorage.removeItem(key)
        }
    })
}

export function isStorageDefault(data: Sync): boolean {
    const current = structuredClone(data)
    current.review = SYNC_DEFAULT.review
    current.showall = SYNC_DEFAULT.showall
    current.quotes.last = SYNC_DEFAULT.quotes.last

    return deepEqual(current, SYNC_DEFAULT)
}

function encodeSettings(data: Partial<Sync>): Record<string, unknown> {
    return Object.fromEntries(Object.entries(data).map(([key, value]) => [SETTINGS_PREFIX + key, value]))
}

function readSettings(data: Record<string, unknown>): Sync {
    const saved = Object.fromEntries(
        Object.entries(data)
            .filter(([key]) => key.startsWith(SETTINGS_PREFIX))
            .map(([key, value]) => [key.slice(SETTINGS_PREFIX.length), value]),
    )
    return { ...structuredClone(SYNC_DEFAULT), ...saved }
}

function isLocalKey(key: string): boolean {
    return Object.hasOwn(LOCAL_DEFAULT, key) || key === 'fonts' || key === 'fontface' || key.startsWith('x-icon-')
}

function readLocal(data: Record<string, unknown>): Local {
    const local = structuredClone(LOCAL_DEFAULT)
    const values = local as unknown as Record<string, unknown>
    for (const key of Object.keys(data)) {
        if (isLocalKey(key)) {
            values[key] = data[key]
        }
    }
    return local
}
