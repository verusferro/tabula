// SPDX-License-Identifier: MPL-2.0
// Ported from github.com/inkadra/inkadra apps/clipper/src/errors.ts

/** What went wrong, in terms the interface can explain and act on. */
export type ErrorKind =
  | 'not_connected'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'too_large'
  | 'unsupported_media'
  | 'offline'
  | 'rate_limited'
  | 'invalid_server'
  | 'permission_denied'
  | 'bad_request'
  | 'server'
  /** A clip the server failed to confirm: the card may be on the board all the same. */
  | 'clip_unconfirmed'

export class ClipperError extends Error {
  readonly kind: ErrorKind
  readonly status?: number
  readonly reason?: string
  readonly retryAfter?: number

  constructor(
    kind: ErrorKind,
    message?: string,
    details: {
      status?: number
      reason?: string
      retryAfter?: number
    } = {},
  ) {
    super(message ?? kind)
    this.name = 'ClipperError'
    this.kind = kind
    this.status = details.status
    this.reason = details.reason
    this.retryAfter = details.retryAfter
  }
}

export interface SerializedError {
  kind: ErrorKind
  message: string
  status?: number
  reason?: string
  retryAfter?: number
}

export function serializeError(err: unknown): SerializedError {
  if (err instanceof ClipperError)
    return {
      kind: err.kind,
      message: err.message,
      status: err.status,
      reason: err.reason,
      retryAfter: err.retryAfter,
    }
  return { kind: 'server', message: err instanceof Error ? err.message : String(err) }
}

/** chrome.i18n key of the message shown for each kind. */
export function errorMessageKey(kind: ErrorKind): string {
  return `error_${kind}`
}
