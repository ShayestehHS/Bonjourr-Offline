import { onSettingsLoad } from '../utils/onsettingsload.ts'
import { stringMaxSize } from '../shared/generic.ts'
import { eventDebounce } from '../utils/debounce.ts'
import { tradThis } from '../utils/translations.ts'

// Constructed stylesheets ignore @import; extension CSP restricts other resource URLs.
const customStyles = new CSSStyleSheet()

function applyStyle(value: string): void {
    const css = stringMaxSize(value, 8080)
    customStyles.replaceSync(css)
    eventDebounce({ css })
}

export function customCss(init?: string, event?: { styling: string }): void {
    if (event) {
        applyStyle(event.styling)

        return
    }

    customStyles.replaceSync(init ?? '')
    document.adoptedStyleSheets.push(customStyles)

    onSettingsLoad(async () => {
        const { createCssEditor } = await import('./csseditor.ts')

        const options = {
            language: 'css',
            lineNumbers: false,
            wordWrap: true,
            insertSpaces: false,
            value: init || '',
        }

        const editor = createCssEditor(options)
        const tabCommand = editor.keyCommandMap.Tab

        editor.textarea.id = 'css-editor-textarea'
        editor.textarea.maxLength = 8080
        editor.textarea.setAttribute('aria-labelledby', 'lbl-css')
        editor.textarea.placeholder = tradThis('Type in your custom CSS')

        editor.on('update', applyStyle)

        editor.keyCommandMap.Tab = (e, selection, value) => {
            if (document.body.matches('.tabbing')) {
                return false
            }

            return tabCommand?.(e, selection, value)
        }
    })
}
