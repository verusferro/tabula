// SPDX-License-Identifier: MPL-2.0
// Minimal MV3 WebExtension ambient types shared by Chrome and Firefox builds.
declare namespace chrome {
  namespace runtime {
    const id: string
    const lastError: { message?: string } | undefined
    function getURL(path: string): string
    function openOptionsPage(): Promise<void>
    function getPlatformInfo(): Promise<{ os: string }>
    function sendMessage(message: unknown): Promise<unknown>
    interface MessageSender {
      id?: string
      url?: string
    }
    const OnInstalledReason: { INSTALL: 'install'; UPDATE: 'update' }
    const onInstalled: {
      addListener(cb: (details: { reason: string }) => void): void
    }
    const onStartup: {
      addListener(cb: () => void): void
    }
    const onMessage: {
      addListener(
        cb: (
          message: unknown,
          sender: MessageSender,
          sendResponse: (response: unknown) => void,
        ) => boolean | void,
      ): void
    }
  }

  namespace storage {
    interface StorageChange {
      oldValue?: unknown
      newValue?: unknown
    }
    const local: {
      get(keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>>
      set(items: Record<string, unknown>): Promise<void>
      remove(keys: string | string[]): Promise<void>
      setAccessLevel?(options: { accessLevel: 'TRUSTED_CONTEXTS' | 'TRUSTED_AND_UNTRUSTED_CONTEXTS' }): Promise<void>
      onChanged: {
        addListener(cb: (changes: Record<string, StorageChange>) => void): void
      }
    }
  }

  namespace tabs {
    interface Tab {
      id?: number
      url?: string
      title?: string
    }
    function query(queryInfo: { active?: boolean; currentWindow?: boolean }): Promise<Tab[]>
    function create(createProperties: { url: string }): Promise<Tab>
  }

  namespace scripting {
    interface InjectionResult<T = unknown> {
      result?: T
    }
    function executeScript<Args extends unknown[], Result>(injection: {
      target: { tabId: number; frameIds?: number[] }
      injectImmediately?: boolean
      func: (...args: Args) => Result | Promise<Result>
      args?: Args
    }): Promise<InjectionResult<Awaited<Result>>[]>
  }

  namespace contextMenus {
    type ContextType = 'all' | 'page' | 'frame' | 'selection' | 'link' | 'editable' | 'image' | 'video' | 'audio'
    interface CreateProperties {
      id?: string
      parentId?: string | number
      title?: string
      contexts?: ContextType[]
    }
    interface OnClickData {
      menuItemId: string | number
      srcUrl?: string
      linkUrl?: string
      selectionText?: string
      frameUrl?: string
      pageUrl?: string
      frameId?: number
    }
    function removeAll(): Promise<void>
    function create(createProperties: CreateProperties, callback?: () => void): number | string
    const onClicked: {
      addListener(cb: (info: OnClickData, tab?: tabs.Tab) => void): void
    }
  }

  namespace commands {
    interface Command {
      name?: string
      shortcut?: string
    }
    function getAll(): Promise<Command[]>
    const onCommand: {
      addListener(cb: (command: string, tab?: tabs.Tab) => void): void
    }
  }

  namespace action {
    function setBadgeBackgroundColor(details: { color: string }): Promise<void>
    function setBadgeText(details: { text: string }): Promise<void>
    function openPopup(): Promise<void>
  }

  namespace permissions {
    function request(permissions: { origins?: string[] }): Promise<boolean>
  }

  namespace i18n {
    function getMessage(messageName: string, substitutions?: string | string[]): string
    function getUILanguage(): string
  }
}
