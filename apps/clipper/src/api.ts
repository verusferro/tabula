// SPDX-License-Identifier: MPL-2.0
// Ported from github.com/inkadra/inkadra apps/clipper/src/api.ts for Notak's /api/arrivee.
import { ClipperError, type ErrorKind } from './errors.ts'

export interface ApiOptions {
  /** Server address from parseServerUrl, without a trailing slash. */
  baseUrl: string
  token?: string
  fetch?: typeof fetch
}

export interface TableauItem {
  id: string
  titre: string
  parent: string | null
}

export interface ArriveePayload {
  titre?: string
  texte?: string
  url?: string
  tableau?: string
}

export interface ArriveeResult {
  ajoutes: number
}

const STATUS_KINDS: Record<number, ErrorKind> = {
  400: 'bad_request',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  413: 'too_large',
  415: 'unsupported_media',
  429: 'rate_limited',
}

/** Client for Notak's /api/arrivee endpoints. Every failure becomes a ClipperError. */
export class NotakApi {
  readonly baseUrl: string
  private readonly token: string | undefined
  private readonly fetchImpl: typeof fetch

  constructor(options: ApiOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '')
    this.token = options.token
    this.fetchImpl = options.fetch ?? ((input, init) => fetch(input, init))
  }

  tableaux(signal?: AbortSignal): Promise<TableauItem[]> {
    return this.request<TableauItem[]>('GET', '/api/arrivee/tableaux', { signal })
  }

  clip(body: ArriveePayload): Promise<ArriveeResult> {
    return this.sendClip({ json: body })
  }

  clipFile(fields: ArriveePayload, file: Blob, filename: string): Promise<ArriveeResult> {
    const form = new FormData()
    if (fields.tableau) form.append('tableau', fields.tableau)
    if (fields.titre) form.append('titre', fields.titre)
    if (fields.texte) form.append('texte', fields.texte)
    if (fields.url) form.append('url', fields.url)
    // The image file goes last so a streaming parser sees the metadata fields first.
    form.append('image', file, filename)
    return this.sendClip({ form })
  }

  /**
   * A 5xx on a clip does not mean the card is missing: the server may have written it
   * and failed to say so. Retried blindly, it would be saved twice.
   */
  private async sendClip(options: { json?: ArriveePayload; form?: FormData }): Promise<ArriveeResult> {
    try {
      return await this.request<ArriveeResult>('POST', '/api/arrivee', options)
    } catch (err) {
      if (err instanceof ClipperError && (err.kind === 'server' || err.status === 500))
        throw new ClipperError('clip_unconfirmed', err.message, err)
      throw err
    }
  }

  private async request<T>(
    method: string,
    path: string,
    options: { json?: unknown; form?: FormData; signal?: AbortSignal } = {},
  ): Promise<T> {
    if (!this.token) throw new ClipperError('not_connected')
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${this.token}`,
    }
    let body: BodyInit | undefined
    if (options.json !== undefined) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(options.json)
    } else if (options.form) {
      body = options.form
    }

    let res: Response
    try {
      res = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers,
        body,
        credentials: 'omit',
        signal: options.signal,
      })
    } catch (err) {
      throw new ClipperError('offline', err instanceof Error ? err.message : undefined)
    }

    if (res.ok) {
      try {
        return (await res.json()) as T
      } catch {
        throw new ClipperError('invalid_server', 'The answer is not JSON.')
      }
    }
    throw await toError(res)
  }
}

async function toError(res: Response): Promise<ClipperError> {
  let payload: { erreur?: string; code?: string } | undefined
  try {
    payload = (await res.json()) as { erreur?: string; code?: string }
  } catch {
    payload = undefined
  }
  const code = payload?.code
  const kind: ErrorKind =
    code === 'jeton_invalide'
      ? 'unauthorized'
      : code === 'tableau_interdit'
        ? 'forbidden'
        : (STATUS_KINDS[res.status] ?? (res.status >= 500 ? 'server' : 'bad_request'))
  const retryHeader = res.headers.get('retry-after')
  const retryAfter = retryHeader ? Number(retryHeader) : undefined
  return new ClipperError(kind, payload?.erreur ?? `HTTP ${res.status}`, {
    status: res.status,
    reason: code,
    retryAfter: retryAfter && Number.isFinite(retryAfter) ? retryAfter : undefined,
  })
}
