// SPDX-License-Identifier: MPL-2.0
// Ported from github.com/inkadra/inkadra apps/clipper/src/options.ts for Notak personal token auth.
import { NotakApi } from './api.ts'
import { ClipperError } from './errors.ts'
import { errorText, localize, t } from './i18n.ts'
import { send } from './messages.ts'
import { parseServerUrl } from './server-url.ts'
import { clearConnection, setConnection } from './storage.ts'

localize()

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const form = $<HTMLFormElement>('connect-form')
const urlInput = $<HTMLInputElement>('server-url')
const tokenInput = $<HTMLInputElement>('api-token')
const connectButton = $<HTMLButtonElement>('connect')
const errorBox = $<HTMLParagraphElement>('error')
const connectedPanel = $<HTMLElement>('connected')
const connectPanel = $<HTMLElement>('connect-panel')

function showError(err: unknown) {
  errorBox.textContent = errorText(err)
  errorBox.hidden = false
}

async function render() {
  const status = await send('status', {})
  connectPanel.hidden = status.connected
  connectedPanel.hidden = !status.connected
  if (status.serverUrl && !urlInput.value) urlInput.value = status.serverUrl
  $('revoked').hidden = !status.revoked
  if (status.connected) {
    $('connected-server').textContent = status.serverUrl ?? ''
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault()
  errorBox.hidden = true
  const address = parseServerUrl(urlInput.value)
  if (!address) {
    showError(new ClipperError('invalid_server'))
    return
  }
  const token = tokenInput.value.trim()
  if (!token) {
    showError(new ClipperError('unauthorized'))
    return
  }
  connectButton.disabled = true
  // Request host permission synchronously inside the click handler (required by Chrome/Firefox).
  chrome.permissions
    .request({ origins: [address.originPattern] })
    .then(async (granted) => {
      if (!granted) throw new ClipperError('permission_denied')
      const api = new NotakApi({ baseUrl: address.base, token })
      await api.tableaux(AbortSignal.timeout(5000))
      await setConnection({ serverUrl: address.base, token })
      tokenInput.value = ''
    })
    .then(render)
    .catch(showError)
    .finally(() => {
      connectButton.disabled = false
    })
})

$('disconnect').addEventListener('click', () => {
  clearConnection().then(render).catch(showError)
})

const shortcutsBtn = $('shortcuts')
if (navigator.userAgent.includes('Firefox')) {
  shortcutsBtn.hidden = true
} else {
  shortcutsBtn.addEventListener('click', () => {
    void chrome.tabs.create({ url: 'chrome://extensions/shortcuts' })
  })
}

void render()
chrome.storage.local.onChanged.addListener((changes) => {
  if ('connection' in changes) void render()
})

void chrome.commands.getAll().then((commands) => {
  const shortcut = commands.find((c) => c.name === 'save-page')?.shortcut
  $('shortcut').textContent = shortcut || t('help_shortcut_unset')
})
