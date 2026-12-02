import { displayInterface } from '../shared/display.ts'
import { colorInput } from '../shared/dom.ts'
import { onSettingsLoad } from '../utils/onsettingsload.ts'
import { debounce } from '../utils/debounce.ts'
import { SYSTEM_OS } from '../defaults.ts'
import { storage } from '../storage.ts'
import { clock } from './clock/index.ts'
import { hexToRGB } from '../shared/generic.ts'

import type { Font } from '../../types/sync.ts'

type CustomFontUpdate = {
    size?: string
    family?: string
    weight?: string
    color?: string
}

const customWeights = ['100', '200', '300', '400', '500', '600', '700', '800', '900']
let currentFont: Font
const saveFont = debounce(() => storage.sync.set({ font: currentFont }), 400)

export const systemfont = (() => {
    const fonts = {
        windows: { placeholder: 'Segoe UI', weights: ['300', '400', '600', '700', '800'] },
        android: { placeholder: 'Roboto', weights: ['100', '300', '400', '500', '700', '900'] },
        linux: { placeholder: 'Fira Sans', weights: ['100', '200', '300', '400', '500', '600', '700', '800', '900'] },
        apple: {
            placeholder: 'SF Pro Display',
            weights: ['100', '200', '300', '400', '500', '600', '700', '800', '900'],
        },
    }

    if (SYSTEM_OS === 'windows') {
        return fonts.windows
    }
    if (SYSTEM_OS === 'android') {
        return fonts.android
    }
    if (SYSTEM_OS === 'mac') {
        return fonts.apple
    }
    if (SYSTEM_OS === 'ios') {
        return fonts.apple
    }

    return fonts.linux
})()

export function customFont(init?: Font, event?: CustomFontUpdate): void {
    if (event) {
        updateCustomFont(event)
        return
    }

    if (init) {
        currentFont = { ...init }
        displayFont(currentFont)
        displayInterface('fonts')
        onSettingsLoad(() => setWeightSettings(init))
    }
}

function updateCustomFont({ family, weight, size, color }: CustomFontUpdate): void {
    const font = currentFont

    if (family !== undefined) {
        font.family = family.trim()
        font.system = true
        font.weightlist = font.family ? customWeights : systemfont.weights

        if (!font.weightlist.includes(font.weight)) {
            font.weight = '400'
        }

        const input = document.getElementById('i_customfont') as HTMLInputElement
        input.value = ''
        input.placeholder = font.family || systemfont.placeholder
        setWeightSettings(font)
    }

    if (weight !== undefined) {
        font.weight = weight
    }

    if (size !== undefined) {
        font.size = size
    }

    if (color !== undefined) {
        font.color = color
        colorInput('font-color', color)
    }

    displayFont(font)
    if (family !== undefined) {
        clock(undefined, {})
    }
    saveFont()
}

function displayFont({ family, size, weight, color = '#ffffff' }: Font): void {
    const clockWeight = systemfont.weights[systemfont.weights.indexOf(weight) - 1] ?? weight
    const style = document.documentElement.style

    style.setProperty('--font-family', family ? `"${CSS.escape(family)}"` : null)
    style.setProperty('--font-weight', weight)
    style.setProperty('--font-weight-clock', family ? weight : clockWeight)
    setFontSize(size)
    setFontColor(color)
}

function setFontSize(size: string): void {
    document.documentElement.style.setProperty('--font-size', `${Number.parseFloat(size) / 16}em`)
}

function setFontColor(color: string): void {
    const rgbColor = hexToRGB(color)

    document.documentElement.style.setProperty('--font-color', `${rgbColor.r}, ${rgbColor.g}, ${rgbColor.b}`)
}

function setWeightSettings({ family, weight }: Font): void {
    const weights = family ? customWeights : systemfont.weights
    const select = document.getElementById('i_weight') as HTMLSelectElement

    for (const option of select.options) {
        option.classList.toggle('hidden', !weights.includes(option.value))
    }
    select.value = weights.includes(weight) ? weight : '400'
}
