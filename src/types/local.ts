export interface Local {
    userQuoteSelection: number
    translations?: Translations
    operaExplained?: true

    // Backgrounds
    backgroundFiles: Record<string, BackgroundFile>
    backgroundCompressFiles?: boolean

    // Links
    [key: `x-icon-${string}`]: string
}

/**
 * Bad planning in version 21: interface structure is image only.
 *
 * Video options "zoom, fade, playbackRate" have been added separately
 * "position" remains image only...
 */
export interface BackgroundFile {
    format: 'image' | 'video'
    lastUsed: string
    selected?: boolean
    video?: {
        playbackRate: number
        fade: number
        zoom: number
    }
    position?: {
        size: string
        x: string
        y: string
    }
}

export type Translations = {
    lang: string
    [key: string]: string
}
