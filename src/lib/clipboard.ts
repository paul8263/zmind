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

export async function readClipboardHtml(): Promise<string | null> {
  const clipboard = clipboardApi()
  if (!clipboard?.read) return null

  try {
    const items = await clipboard.read()
    for (const item of items) {
      if (!item.types.includes('text/html')) continue
      const blob = await item.getType('text/html')
      return await blob.text()
    }
  } catch {
    return null
  }

  return null
}

export async function writeClipboardContent(text: string, html: string): Promise<boolean> {
  const clipboard = clipboardApi()
  if (!clipboard) return false

  try {
    if (html && typeof ClipboardItem !== 'undefined' && clipboard.write) {
      await clipboard.write([
        new ClipboardItem({
          'text/plain': new Blob([text], { type: 'text/plain' }),
          'text/html': new Blob([html], { type: 'text/html' }),
        }),
      ])
      return true
    }
  } catch {
    // Fall through to plain text when rich clipboard access is unavailable.
  }

  return writeClipboardText(text)
}
