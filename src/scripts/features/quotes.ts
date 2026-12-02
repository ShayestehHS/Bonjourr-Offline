import { needsChange, userDate } from '../shared/time.ts'
import { displayInterface } from '../shared/display.ts'
import { isEvery } from '../shared/assert.ts'
import { storage } from '../storage.ts'
import { parse } from '../utils/parse.ts'

import type { Quote, QuoteUserInput } from '../../types/shared.ts'
import type { Quotes, Sync } from '../../types/sync.ts'
import type { Local } from '../../types/local.ts'

type QuotesInit = {
    sync: Sync
    local: Local
}

type QuotesUpdate = {
    author?: boolean
    refresh?: true
    userlist?: string
    frequency?: string
}

export async function quotes(init?: QuotesInit, update?: QuotesUpdate): Promise<void> {
    if (update) {
        await updateQuotes(update)
        return
    }

    if (!init) {
        return
    }

    const settings = init.sync.quotes
    const list = csvUserInputToQuotes(settings.userlist)
    let selection = init.local.userQuoteSelection ?? 0

    if (settings.on && list.length > 0 && needsChange(settings.frequency, settings.last ?? 0)) {
        selection = selectQuote(list.length, selection, settings)
        storage.sync.set({ quotes: settings })
    }

    insertToDom(list[selection] ?? list[0])
    toggleAuthorAlwaysOn(settings.author)
    document.getElementById('quotes_container')?.classList.toggle('hidden', !settings.on)
    displayInterface('quotes')
}

async function updateQuotes({ author, frequency, userlist, refresh }: QuotesUpdate): Promise<void> {
    const { quotes } = await storage.sync.get('quotes')

    if (author !== undefined) {
        quotes.author = author
        toggleAuthorAlwaysOn(author)
    }

    if (isEvery(frequency)) {
        quotes.frequency = frequency
    }

    if (userlist !== undefined) {
        const input = userlist.trim()
        const legacy = input.startsWith('[[') ? parse<unknown>(input) : undefined
        quotes.userlist = isLegacyQuotes(legacy) ? oldJSONToCSV(legacy) : input
        insertToDom(csvUserInputToQuotes(quotes.userlist)[0])
        document.getElementById('i_qtlist')?.blur()
        await storage.local.set({ userQuoteSelection: 0 })
        quotes.last = userDate().getTime()
    }

    if (refresh) {
        const list = csvUserInputToQuotes(quotes.userlist)
        if (list.length > 0) {
            const { userQuoteSelection } = await storage.local.get('userQuoteSelection')
            insertToDom(list[selectQuote(list.length, userQuoteSelection ?? 0, quotes)])
        }
    }

    await storage.sync.set({ quotes })
}

function selectQuote(length: number, previous: number, quotes: Quotes): number {
    const offset = 1 + Math.floor(Math.random() * (length - 1))
    const choice = previous >= 0 && previous < length
        ? (previous + offset) % length
        : Math.floor(Math.random() * length)

    quotes.last = userDate().getTime()
    storage.local.set({ userQuoteSelection: choice })
    return choice
}

// ─── DOM

function toggleAuthorAlwaysOn(state: boolean): void {
    document.getElementById('author')?.classList.toggle('always-on', state)
}

function insertToDom(quote?: Quote): void {
    const quoteDom = document.getElementById('quote')
    const authorDom = document.getElementById('author')

    if (!(quoteDom && authorDom)) {
        return
    }

    quoteDom.textContent = quote?.content.replace(/\\n/g, '\n') ?? ''
    authorDom.textContent = quote?.author ?? ''
}

function isLegacyQuotes(input: unknown): input is QuoteUserInput {
    return Array.isArray(input) && input.every((row) =>
        Array.isArray(row) && row.length === 2 && row.every((cell) => typeof cell === 'string')
    )
}

// ─── HELPERS

function csvUserInputToQuotes(csv?: string | QuoteUserInput): Quote[] {
    if (!csv) {
        return []
    }

    // convert <1.19.0 json format to csv
    if (Array.isArray(csv)) {
        return csvToQuotes(oldJSONToCSV(csv))
    }

    return csvToQuotes(csv)
}

export function oldJSONToCSV(input: QuoteUserInput): string {
    return input.map((val) => val.join(',')).join('\n')
}

function csvToQuotes(csv: string): Quote[] {
    const rows = csv.split('\n')
    const quotes: Quote[] = []

    for (const row of rows) {
        const comma = row.indexOf(',')
        const content = row.slice(comma + 1).trim()

        if (content) {
            const author = comma < 0 ? '' : row.slice(0, comma).trim()
            quotes.push({ author, content })
        }
    }

    return quotes
}
