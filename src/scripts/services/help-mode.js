const helpSettingsPrefix = 'settings:'
let hasExportedSettings = false
let helpModeShown = false
let helpReturnFocus

globalThis.addEventListener('load', () => {
    setTimeout(() => {
        if (!document.body.classList.contains('init')) {
            return
        }

        const prompt = insertHelpTemplate('help-mode-prompt')
        prompt.hidden = helpModeShown
        prompt.querySelector('#open-help-mode').addEventListener('click', () => toggleHelpMode(true))
        prompt.querySelector('.export').addEventListener('click', () => downloadSettings(prompt))
    }, 5000)

    document.addEventListener('keydown', (event) => {
        const { key, shiftKey, ctrlKey, metaKey } = event
        if ((ctrlKey || metaKey) && shiftKey && [',', '/', '?'].includes(key)) {
            event.preventDefault()
            toggleHelpMode(!helpModeShown)
        } else if (key === 'Escape' && helpModeShown) {
            toggleHelpMode(false)
        }
    })
})

function insertHelpTemplate(id) {
    const template = document.getElementById(`${id}-template`)
    const container = template.content.cloneNode(true).querySelector(`#${id}`)
    document.documentElement.prepend(container)
    return container
}

async function getSavedSettings() {
    const { syncStorage, ...data } = await chrome.storage.local.get()
    return {
        ...syncStorage,
        ...Object.fromEntries(
            Object.entries(data)
                .filter(([key]) => key.startsWith(helpSettingsPrefix))
                .map(([key, value]) => [key.slice(helpSettingsPrefix.length), value]),
        ),
    }
}

async function downloadSettings(container) {
    const status = container.querySelector('.help-status')
    try {
        const settings = await getSavedSettings()
        const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `bonjourr-${new Date().toISOString().slice(0, 10)}.json`
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)

        hasExportedSettings = true
        const reset = document.querySelector('#help-mode .reset')
        if (reset) {
            reset.disabled = false
        }
        status.textContent = 'Settings backup created.'
    } catch (error) {
        status.textContent = `Could not create a settings backup: ${error.message}`
    }
}

async function resetSettings(button, status) {
    if (!confirm('Reset settings on this device and reload the page?')) {
        return
    }

    button.disabled = true
    status.textContent = 'Resetting settings…'
    try {
        await navigator.locks.request('bonjourr-storage', async () => {
            const data = await chrome.storage.local.get()
            const keys = Object.keys(data).filter((key) => key.startsWith(helpSettingsPrefix) || key === 'syncStorage')
            await chrome.storage.local.remove(keys)
        })
        location.reload()
    } catch (error) {
        button.disabled = false
        status.textContent = `Could not reset settings: ${error.message}`
    }
}

async function loadDiagnostics(container) {
    const output = container.querySelector('#help-storage-settings')
    try {
        const data = await getSavedSettings()
        output.textContent = Object.keys(data).length ? JSON.stringify(data, null, 2) : 'No settings saved yet.'
    } catch (error) {
        output.textContent = `Could not read settings: ${error.message}`
    }
}

function toggleHelpMode(show) {
    let container = document.getElementById('help-mode')
    if (!container) {
        container = insertHelpTemplate('help-mode')
        const reset = container.querySelector('.reset')
        reset.disabled = !hasExportedSettings
        reset.addEventListener('click', () => resetSettings(reset, container.querySelector('.help-status')))
        container.querySelector('.export').addEventListener('click', () => downloadSettings(container))
        container.querySelector('.close').addEventListener('click', () => toggleHelpMode(false))
    }

    if (show) {
        helpReturnFocus = document.activeElement
    }

    helpModeShown = show
    const prompt = document.getElementById('help-mode-prompt')
    if (prompt) {
        prompt.hidden = show
    }
    document.body.classList.toggle('help-mode-active', show)
    container.classList.toggle('shown', show)
    if (show) {
        container.querySelector('h1').focus()
        loadDiagnostics(container)
    } else {
        helpReturnFocus?.focus()
    }
}
