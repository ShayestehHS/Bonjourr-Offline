import { handleBackgroundActions, initBackgroundActionsEvents } from '../contextmenu.ts'
import { TEXTURE_RANGES } from './textures.ts'
import {
    addLocalBackgrounds,
    initFilesSettingsOptions,
    localFilesCacheControl,
    setCurrentVideo,
} from './local.ts'

import { colorInput, turnRefreshButton, webkitRangeTrackColor } from '../../shared/dom.ts'
import { rgbToHex } from '../../shared/generic.ts'
import { debounce } from '../../utils/debounce.ts'
import { storage } from '../../storage.ts'

import type { Background, BackgroundImage, BackgroundVideo, Frequency } from '../../../types/shared.ts'
import type { Backgrounds, Sync } from '../../../types/sync.ts'
import type { Local } from '../../../types/local.ts'

type BackgroundSize = 'full' | 'small'

type BackgroundType = 'files' | 'color'

interface BackgroundUpdate {
    freq?: string
    type?: string
    blur?: string
    blurenter?: true
    color?: string
    files?: FileList | null
    bright?: string
    fadein?: string
    refresh?: Event
    texture?: string
    texturecolor?: string
    texturesize?: string
    textureopacity?: string
    mute?: boolean
}

const propertiesUpdateDebounce = debounce(filtersUpdate, 600)
const colorUpdateDebounce = debounce(solidUpdate, 600)
const fadeinPreviewDebounce = debounce(previewFadein, 200)
let fadeinTimeout: ReturnType<typeof setTimeout>
let currentBackgroundType: BackgroundType

export function getBackgroundType(backgrounds: Backgrounds, local: Local): BackgroundType {
    const { type } = backgrounds

    if (type === 'files' || type === 'color') {
        return type
    }

    // Older configurations can still name a remote source.
    for (const id in local.backgroundFiles) {
        if (Object.hasOwn(local.backgroundFiles, id)) {
            return 'files'
        }
    }

    return 'color'
}

export function backgroundsInit(sync: Sync, local: Local, init?: true): void {
    const backgrounds = sync.backgrounds
    const type = getBackgroundType(backgrounds, local)
    currentBackgroundType = type

    if (init) {
        // Rush background opacity to reduce black frames
        const isColor = type === 'color'
        const noFadeIn = backgrounds.fadein === 0
        const wrapper = document.getElementById('background-wrapper')

        if (isColor || noFadeIn) {
            wrapper?.classList.remove('hidden')
        }

        initBackgroundActionsEvents()

        document.addEventListener('visibilitychange', pauseVideoOnVisibilityChange)
    }

    applyFilters(backgrounds)
    applyTexture(backgrounds.texture)
    handleBackgroundActions(backgrounds, type)

    if (type === 'files') {
        localFilesCacheControl(backgrounds, local)
    } else {
        applyBackground(backgrounds.color)
    }
}

// 	Storage update

export async function backgroundUpdate(update: BackgroundUpdate): Promise<void> {
    const data = await storage.sync.get('backgrounds')
    const local = await storage.local.get()

    const type = getBackgroundType(data.backgrounds, local)

    if (update.blurenter) {
        if (type === 'files') {
            await localFilesCacheControl(data.backgrounds, local, { resolution: 'full' })
        }
        return
    }

    if (update.blur !== undefined) {
        applyFilters({ blur: Number.parseFloat(update.blur) })
        propertiesUpdateDebounce({ blur: Number.parseFloat(update.blur) })
        return
    }

    if (update.bright !== undefined) {
        applyFilters({ bright: Number.parseFloat(update.bright) })
        propertiesUpdateDebounce({ bright: Number.parseFloat(update.bright) })
        return
    }

    if (update.fadein !== undefined) {
        applyFilters({ fadein: Number.parseInt(update.fadein) })
        propertiesUpdateDebounce({ fadein: Number.parseFloat(update.fadein) })
        fadeinPreviewDebounce(Number.parseFloat(update.fadein))
        return
    }

    if (update.type === 'files' || update.type === 'color') {
        data.backgrounds.type = update.type
        storage.sync.set({ backgrounds: data.backgrounds })
        handleBackgroundOptions(data.backgrounds, update.type)
        backgroundsInit(data, local)
        return
    }

    if (isFrequency(update.freq)) {
        data.backgrounds.frequency = update.freq

        storage.sync.set({ backgrounds: data.backgrounds })
        handleBackgroundActions(data.backgrounds, type)
    }

    if (update.refresh) {
        if (type === 'files') {
            localFilesCacheControl(data.backgrounds, local, { refresh: true })
        }

        turnRefreshButton(update.refresh, true)
    }

    if (update.color) {
        colorInput('solid-background', update.color)
        applyBackground(update.color)
        colorUpdateDebounce(update.color)
    }

    if (update.files) {
        addLocalBackgrounds(update.files, local)
    }

    if (update.mute !== undefined) {
        data.backgrounds.mute = update.mute
        storage.sync.set({ backgrounds: data.backgrounds })
    }

    // Textures

    if (update.texturecolor !== undefined) {
        data.backgrounds.texture.color = update.texturecolor
        propertiesUpdateDebounce({ texture: data.backgrounds.texture })
        colorInput('texture-color', update.texturecolor)
        applyTexture(data.backgrounds.texture)
    }

    if (update.textureopacity !== undefined) {
        data.backgrounds.texture.opacity = Number.parseFloat(update.textureopacity)
        propertiesUpdateDebounce({ texture: data.backgrounds.texture })
        applyTexture(data.backgrounds.texture)
    }

    if (update.texturesize !== undefined) {
        data.backgrounds.texture.size = Number.parseInt(update.texturesize)
        propertiesUpdateDebounce({ texture: data.backgrounds.texture })
        applyTexture(data.backgrounds.texture)
    }

    if (isBackgroundTexture(update.texture)) {
        data.backgrounds.texture.type = update.texture
        storage.sync.set({ backgrounds: data.backgrounds })
        applyTexture(data.backgrounds.texture)
        handleTextureOptions(data.backgrounds)
    }

    document.dispatchEvent(
        new CustomEvent('updateSettingsBeforeInit', {
            detail: data,
        }),
    )
}

async function filtersUpdate({ blur, bright, fadein, texture }: Partial<Backgrounds>): Promise<void> {
    const data = await storage.sync.get('backgrounds')

    if (blur !== undefined) {
        data.backgrounds.blur = blur
    }
    if (bright !== undefined) {
        data.backgrounds.bright = bright
    }
    if (fadein !== undefined) {
        data.backgrounds.fadein = fadein
    }
    if (texture !== undefined) {
        data.backgrounds.texture = texture
    }

    storage.sync.set({ backgrounds: data.backgrounds })
}

async function solidUpdate(value: string): Promise<void> {
    const data = await storage.sync.get('backgrounds')
    data.backgrounds.color = value
    storage.sync.set({ backgrounds: data.backgrounds })
}

function previewFadein(ms: number): void {
    const wrapper = document.getElementById('background-wrapper')
    const setOpacity = (val: number) => wrapper?.setAttribute('style', `opacity: ${val}`)

    clearTimeout(fadeinTimeout)
    fadeinTimeout = setTimeout(() => setOpacity(1), ms)
    setOpacity(0)
}

// 	Apply to DOM

export function applyBackground(media: string | Background, res?: BackgroundSize): void {
    const mediaWrapper = document.getElementById('background-media') as HTMLDivElement
    const wrapper = document.getElementById('background-wrapper')

    if (typeof media === 'string') {
        mediaWrapper.querySelectorAll('video').forEach((video) => video.pause())
        mediaWrapper.replaceChildren()
        document.documentElement.style.setProperty('--solid-background', media)
        wrapper?.setAttribute('data-type', 'color')
        wrapper?.classList.remove('hidden')
        return
    }

    if (currentBackgroundType !== 'files') {
        return
    }

    const resolution = media.mimetype === 'image/gif' ? 'full' : res ?? detectBackgroundSize()
    const src = media.urls[resolution]
    const item = media.format === 'image' ? createImageItem(src, media) : createVideoItem(src, media)
    wrapper?.setAttribute('data-type', 'files')

    item.dataset.res = resolution
    mediaWrapper.prepend(item)

    const previous = item.nextElementSibling
    if (previous) {
        previous.classList.add('hiding')
        setTimeout(() => previous.remove(), 1200)
    }
}

export function applyEmptyFilesBackground(color: string): void {
    if (currentBackgroundType === 'files') {
        applyBackground(color)
    }
}

function createImageItem(src: string, media: BackgroundImage): HTMLDivElement {
    const backgroundsWrapper = document.getElementById('background-wrapper')
    const div = document.createElement('div')
    const img = new Image()

    img.addEventListener('load', () => {
        const isSmall = img.width <= 256 && img.height <= 256
        const isPng = !!media.mimetype?.includes('png')

        div?.classList.toggle('pixelated', isPng && isSmall)
        backgroundsWrapper?.classList.remove('hidden')
        applyThemeColor(media, img)
    })

    img.src = src

    div.classList.add('background-image')
    div.style.backgroundImage = `url(${src})`

    if (media?.file?.position) {
        const { size, x, y } = media.file.position

        div.style.backgroundSize = size
        div.style.backgroundPositionX = x
        div.style.backgroundPositionY = y
    }

    return div
}

function createVideoItem(src: string, media: BackgroundVideo): HTMLElement {
    const backgroundsWrapper = document.getElementById('background-wrapper')
    const looper = setCurrentVideo(src, 4000, 1)
    const container = looper.getContainer()

    looper.loop()

    if (media?.file?.video) {
        const { playbackRate, zoom, fade } = media.file.video

        container.style.transform = `scale(${zoom})`
        looper.setPlaybackRate(playbackRate)
        looper.setFadeTime(fade)
    }

    backgroundsWrapper?.classList.remove('hidden')

    return container
}

function applyFilters({ blur, bright, fadein }: Partial<Backgrounds>): void {
    if (blur !== undefined) {
        document.documentElement.style.setProperty('--blur', `${blur}px`)
        document.body.classList.toggle('blurred', blur >= 15)
    }

    if (bright !== undefined) {
        document.documentElement.style.setProperty('--brightness', `${bright}`)
    }

    if (fadein !== undefined) {
        document.documentElement.style.setProperty('--fade-in', `${fadein}ms`)
    }
}

function applyTexture(texture: Backgrounds['texture']): void {
    const wrapper = document.getElementById('background-wrapper')
    const domtexture = document.getElementById('background-texture')

    if (!(domtexture && wrapper)) {
        return
    }

    const ranges = TEXTURE_RANGES[texture.type]
    const color = texture.color ?? ranges.color
    const size = texture.size ?? ranges.size.value
    const opacity = texture.opacity ?? ranges.opacity.value

    wrapper.dataset.texture = texture.type
    document.documentElement.style.setProperty('--texture-color', `${color}`)
    document.documentElement.style.setProperty('--texture-color-transparent', `${color}77`)
    document.documentElement.style.setProperty('--texture-opacity', `${opacity}`)
    document.documentElement.style.setProperty('--texture-size', `${size}px`)
}

// 	Settings options

export function initBackgroundOptions(sync: Sync, local: Local): void {
    initFilesSettingsOptions(local)
    handleBackgroundOptions(sync.backgrounds, getBackgroundType(sync.backgrounds, local))
}

function handleBackgroundOptions(backgrounds: Backgrounds, type: BackgroundType): void {
    const hasLocalFiles = type === 'files'

    document.getElementById('local_options')?.classList.toggle('shown', hasLocalFiles)
    document.getElementById('solid_options')?.classList.toggle('shown', !hasLocalFiles)
    document.getElementById('background-freq-option')?.classList.toggle('shown', hasLocalFiles)
    document.getElementById('background-filters-options')?.classList.toggle('shown', hasLocalFiles)
    document.getElementById('background-video-sound-options')?.classList.toggle('shown', hasLocalFiles)

    handleTextureOptions(backgrounds)
    handleBackgroundActions(backgrounds, type)
}

function handleTextureOptions(backgrounds: Backgrounds): void {
    const hasTexture = backgrounds.texture.type !== 'none'

    document.getElementById('background-texture-options')?.classList.toggle('shown', hasTexture)

    if (hasTexture) {
        const iOpacity = document.querySelector<HTMLInputElement>('#i_texture-opacity')
        const iSize = document.querySelector<HTMLInputElement>('#i_texture-size')
        const colorOption = document.querySelector<HTMLElement>('#background-texture-color-option')

        const ranges = TEXTURE_RANGES[backgrounds.texture.type]
        const { opacity, size } = backgrounds.texture

        // shows and hides texture color option
        colorOption?.classList.toggle('shown', ranges.color !== undefined)

        if (iOpacity) {
            iOpacity.min = ranges.opacity.min
            iOpacity.max = ranges.opacity.max
            iOpacity.step = ranges.opacity.step
            iOpacity.value = opacity === undefined ? ranges.opacity.value : opacity.toString()
            webkitRangeTrackColor(iOpacity)
        }

        if (iSize) {
            iSize.min = ranges.size.min
            iSize.max = ranges.size.max
            iSize.step = ranges.size.step
            iSize.value = size === undefined ? ranges.size.value : size.toString()
            webkitRangeTrackColor(iSize)
        }
    }
}

function detectBackgroundSize(): 'full' | 'small' {
    return document.body.className.includes('blurred') ? 'small' : 'full'
}

function applyThemeColor(image: BackgroundImage, img: HTMLImageElement): void {
    let color = image.color

    if (!color) {
        color = getAverageColor(img)
    }

    if (color) {
        const fadein = Number.parseInt(document.documentElement.style.getPropertyValue('--fade-in'))
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color)

        setTimeout(() => {
            document.documentElement.style.setProperty('--average-color', color)
        }, fadein)
    }
}

function pauseVideoOnVisibilityChange(): void {
    document.querySelectorAll('video')?.forEach((video) => {
        if (document.hidden) {
            video.pause()
        } else {
            video.play()
        }
    })
}

function getAverageColor(img: HTMLImageElement): undefined | string {
    try {
        // Create a canvas element
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')

        // resizing the image for better performance
        const maxDimension = 100

        // Calculate the scaling factor to maintain aspect ratio
        const scale = Math.min(maxDimension / img.width, maxDimension / img.height)

        // Set canvas dimensions to the scaled image dimensions
        canvas.width = img.width * scale
        canvas.height = img.height * scale

        // Draw the image onto the canvas
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height)

        // Get the image data from the canvas
        const imageData = ctx?.getImageData(0, 0, canvas.width, canvas.height)
        const data = imageData?.data

        let r = 0
        let g = 0
        let b = 0
        let count = 0

        // Loop through the image data and sum the color values
        if (data) {
            for (let i = 0; i < data.length; i += 4) {
                r += data[i]
                g += data[i + 1]
                b += data[i + 2]
                count++
            }
        }

        // Calculate the average color
        r = Math.floor(r / count)
        g = Math.floor(g / count)
        b = Math.floor(b / count)

        // Output the average color in RGB format
        return rgbToHex(r, g, b)
    } catch (_error) {
        //...
    }
}

export function toggleMuteStatus(muted = true): void {
    document.querySelectorAll<HTMLVideoElement>('#background-media video').forEach((video) => {
        video.dispatchEvent(
            new CustomEvent('muteStatusChange', {
                detail: {
                    status: muted,
                },
            }),
        )
    })
}

function isBackgroundTexture(str = ''): str is Sync['backgrounds']['texture']['type'] {
    return [
        'none',
        'grain',
        'verticalDots',
        'diagonalDots',
        'topographic',
        'checkerboard',
        'isometric',
        'grid',
        'verticalLines',
        'horizontalLines',
        'diagonalStripes',
        'verticalStripes',
        'horizontalStripes',
        'diagonalLines',
        'aztec',
        'circuitBoard',
        'ticTacToe',
        'endlessClouds',
        'vectorGrain',
        'waves',
        'honeycomb',
    ].includes(str)
}
function isFrequency(str = ''): str is Frequency {
    return ['tabs', 'hour', 'day', 'period', 'pause'].includes(str)
}
