import { EXTENSION, IS_MOBILE, PLATFORM, SEARCHBAR_ENGINES } from '../defaults.ts'
import { opacityFromHex, stringMaxSize } from '../shared/generic.ts'
import { hexColorFromSplitRange } from '../shared/dom.ts'
import { tradThis } from '../utils/translations.ts'
import { eventDebounce } from '../utils/debounce.ts'
import { storage } from '../storage.ts'

import type { SearchEngines } from '../../types/shared.ts'
import type { Searchbar } from '../../types/sync.ts'
import { networkForm } from '../shared/form.ts'
import { toggleSettingsDropdown } from '../settings.ts'

type SearchbarUpdate = {
    engine?: string
    newtab?: boolean
    width?: string
    placeholder?: string
    request?: true
    background?: true
}

const customEngineForm = networkForm('f_sbrequest')
const domainPattern = /^(?!.*\s)(?:https?:\/\/)?([a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.[a-zA-Z0-9-]{2,})/i

const domcontainer = document.getElementById('sb_container') as HTMLDivElement | undefined
const domsearchbar = document.getElementById('searchbar') as HTMLInputElement | undefined
const dombuttons = document.getElementById('sb-buttons') as HTMLDivElement | undefined
const emptyButton = document.getElementById('sb_empty')

const display = (shown = false) => domcontainer?.classList.toggle('hidden', !shown)
const setEngine = (value = 'google') => domcontainer?.setAttribute('data-engine', value)
const setRequest = (value = '') => domcontainer?.setAttribute('data-request', stringMaxSize(value, 512))
const setNewtab = (value = false) => domcontainer?.setAttribute('data-newtab', value.toString())
const setPlaceholder = (value = '') => domsearchbar?.setAttribute('placeholder', value)
const setWidth = (value = 30) =>
    document.documentElement.style.setProperty('--searchbar-width', `${value.toString()}em`)
const setBackground = (value = '#fff2') => {
    document.documentElement.style.setProperty('--searchbar-background', value)
    document
        .getElementById('sb_container')
        ?.classList.toggle('opaque', value.includes('#fff') && opacityFromHex(value) > 7)
}

export function searchbar(init?: Searchbar, update?: SearchbarUpdate): void {
    if (update) {
        updateSearchbar(update)
        return
    }

    try {
        display(init?.on)
        setWidth(init?.width)
        setEngine(init?.engine)
        setRequest(init?.request)
        setNewtab(init?.newtab)
        setPlaceholder(init?.placeholder)
        setBackground(init?.background)

        dombuttons?.addEventListener('click', focusSearchbar)
        emptyButton?.addEventListener('click', removeInputText)
        domcontainer?.addEventListener('submit', submitSearch)
        domsearchbar?.addEventListener('input', handleUserInput)

        // closes context menu when searchbar is focused
        domsearchbar?.addEventListener('focus', () => {
            document.dispatchEvent(new Event('close-edit'))
            domsearchbar.focus()
        })

        document.addEventListener('keydown', searchbarShortcut)
    } catch (_) {
        //...
    }
}

async function updateSearchbar({
    engine,
    newtab,
    background,
    placeholder,
    request,
    width,
}: SearchbarUpdate): Promise<void> {
    const { searchbar } = await storage.sync.get('searchbar')

    if (!searchbar) {
        return
    }

    if (isValidEngine(engine)) {
        toggleSettingsDropdown('searchbar_request', engine === 'custom')
        searchbar.engine = engine
        setEngine(engine)
    }

    if (newtab !== undefined) {
        searchbar.newtab = newtab
        setNewtab(newtab)
    }

    if (width !== undefined) {
        searchbar.width = Number.parseInt(width)
        setWidth(searchbar.width)
    }

    if (placeholder !== undefined) {
        searchbar.placeholder = placeholder
        setPlaceholder(placeholder)
    }

    if (background) {
        searchbar.background = hexColorFromSplitRange('sb-background-range')
        setBackground(searchbar.background)
    }

    if (request) {
        const form = document.querySelector<HTMLFormElement>('#f_sbrequest')

        if (!form) {
            return
        }

        const formdata = new FormData(form)
        const value = formdata.get('sbrequest')?.toString() ?? ''
        const noQueryPlaceholder = !value.includes('%s') && value.length > 0
        const badCustomDomain = !value.match(domainPattern)

        if (badCustomDomain) {
            customEngineForm.warn(tradThis('URL seems wrong'))
            return
        }
        if (noQueryPlaceholder) {
            customEngineForm.warn(tradThis('No %s present in URL'))
            return
        }

        searchbar.request = stringMaxSize(value, 512)
        setRequest(searchbar.request)
        customEngineForm.accept()
    }

    eventDebounce({ searchbar })
}

//
//	Search Submission
//

function isValidUrl(string: string): boolean {
    try {
        const basicURL = !!new URL(string)
        const regexMatch = domainPattern.test(string)
        return basicURL && regexMatch
    } catch (_) {
        return false
    }
}

function createSearchUrl(val: string, engine: string): string {
    const urls: Record<SearchEngines, string> = {
        default: '',
        google: 'https://www.google.com/search?q=%s',
        ddg: 'https://duckduckgo.com/?q=%s',
        startpage: 'https://www.startpage.com/do/search?query=%s',
        qwant: 'https://www.qwant.com/?q=%s',
        yahoo: 'https://search.yahoo.com/search?q=%s',
        bing: 'https://www.bing.com/search?q=%s',
        brave: 'https://search.brave.com/search?q=%s',
        ecosia: 'https://www.ecosia.org/search?q=%s',
        lilo: 'https://search.lilo.org/?q=%s',
        baidu: 'https://www.baidu.com/s?wd=%s',
        custom: domcontainer?.dataset.request || '',
    }

    if (!isValidEngine(engine)) {
        return 'about:blank'
    }

    if (engine === 'custom' && !urls.custom) {
        return 'about:blank'
    }

    let result = ''
    const query = encodeURIComponent(val ?? '')
    const localizedEngine = tradThis(engine)

    result = localizedEngine.includes('%s') ? localizedEngine : urls[engine]
    result = result.replace('%s', query)

    return result
}

function submitSearch(e: Event): void {
    e.preventDefault()

    const canUseDefault = !IS_MOBILE && (PLATFORM === 'chrome' || PLATFORM === 'firefox')
    const newtab = domcontainer?.dataset.newtab === 'true'
    const val = domsearchbar?.value
    let engine = domcontainer?.dataset.engine ?? 'default'

    if (!val) {
        return
    }

    if (canUseDefault && engine === 'default') {
        ;(EXTENSION as typeof chrome)?.search.query({
            disposition: newtab ? 'NEW_TAB' : 'CURRENT_TAB',
            text: val,
        })
        return
    }

    engine = engine.replace('default', 'google')

    const hasProtocol = val.startsWith('http://') || val.startsWith('https://')
    const domainUrl = hasProtocol ? val : `https://${val}`
    const searchUrl = createSearchUrl(val, engine)
    const url = isValidUrl(domainUrl) ? domainUrl : searchUrl
    const target = newtab ? '_blank' : '_self'

    globalThis.open(url, target)
    return
}

//
//	Searchbar Events
//

function handleUserInput(): void {
    toggleInputButton(!!domsearchbar?.value)
}

function toggleInputButton(enabled: boolean): void {
    document.getElementById('sb-buttons')?.classList.toggle('shown', enabled)
    document.getElementById('sb_empty')?.toggleAttribute('disabled', !enabled)
    document.getElementById('sb_submit')?.toggleAttribute('disabled', !enabled)
}

function removeInputText(): void {
    if (domsearchbar) {
        domsearchbar.focus()
        domsearchbar.value = ''
        toggleInputButton(false)
    }
}

function focusSearchbar(): void {
    if (dombuttons?.classList.contains('shown') === false) {
        domsearchbar?.focus()
    }
}

function searchbarShortcut(event: KeyboardEvent): void {
    const target = event.target as Element
    const fromBody = target.tagName === 'BODY'

    if (fromBody && event.key === '/') {
        domsearchbar?.focus()
        domsearchbar?.select()
        event.preventDefault()
    }
}

function isValidEngine(str = ''): str is SearchEngines {
    return SEARCHBAR_ENGINES.includes(str as SearchEngines)
}
