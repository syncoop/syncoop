import { browserSupportsWebAuthn } from '@simplewebauthn/browser'

export const isSupported = () => browserSupportsWebAuthn()

/** The user closed the window of the browser, or waited for too long. */
export const isCanceled = error => ['NotAllowedError', 'AbortError'].includes(error?.name)
