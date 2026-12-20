// Riders share by message, not by file. On a phone this opens the share sheet (WhatsApp is one
// tap). Elsewhere it copies the text. Nothing is sent anywhere by the app itself.
export type Shared = 'shared' | 'copied' | 'failed'

export async function share(text: string, title = 'RoadRelay'): Promise<Shared> {
  try {
    if (typeof navigator.share === 'function') {
      await navigator.share({ title, text })
      return 'shared'
    }
  } catch (e) {
    // Closing the sheet is not a failure and should not fall through to the clipboard.
    if (e instanceof DOMException && e.name === 'AbortError') return 'failed'
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}

export const whatsapp = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`

export const shareNote: Record<Shared, string> = {
  shared: 'Shared.',
  copied: 'Copied. Paste it into a message.',
  failed: 'Could not share. Select the text and copy it.',
}
