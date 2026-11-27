function clipboardApi(): Clipboard | null {
  if (typeof navigator === 'undefined') return null

  return navigator.clipboard ?? null
}

export async function readClipboardText(): Promise<string | null> {
  const clipboard = clipboardApi()
  if (!clipboard) return null

  try {
    return await clipboard.readText()
  } catch {
    return null
  }
}

export async function writeClipboardText(text: string): Promise<boolean> {
  const clipboard = clipboardApi()
  if (!clipboard) return false

  try {
    await clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
