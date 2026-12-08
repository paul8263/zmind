const EDITABLE_SELECTOR = 'input, textarea, select, [contenteditable="true"]'

export function isEditableContextTarget(target: EventTarget | null): boolean {
  return (
    typeof HTMLElement !== 'undefined' &&
    target instanceof HTMLElement &&
    Boolean(target.closest(EDITABLE_SELECTOR))
  )
}

export function shouldSuppressContextMenu(event: {
  defaultPrevented: boolean
  target: EventTarget | null
}): boolean {
  if (event.defaultPrevented) return false
  return !isEditableContextTarget(event.target)
}

export function positionContextMenu(
  element: HTMLElement | null | undefined,
  x: number,
  y: number,
): { x: number; y: number } | null {
  if (!element) return null

  const rect = element.getBoundingClientRect()
  return {
    x: Math.max(8, Math.min(x, window.innerWidth - rect.width - 8)),
    y: Math.max(8, Math.min(y, window.innerHeight - rect.height - 8)),
  }
}

export function collectContextMenuItems(
  element: HTMLElement | null | undefined,
  selector: string,
): HTMLButtonElement[] {
  if (!element) return []
  return Array.from(element.querySelectorAll<HTMLButtonElement>(selector))
}

export function focusContextMenuItem(
  element: HTMLElement | null | undefined,
  selector: string,
  direction: 1 | -1,
): void {
  const items = collectContextMenuItems(element, selector)
  if (items.length === 0) return

  const index = items.indexOf(document.activeElement as HTMLButtonElement)
  const next = index < 0 ? 0 : (index + direction + items.length) % items.length
  items[next]?.focus({ preventScroll: true })
}

export function focusFirstContextMenuItem(
  element: HTMLElement | null | undefined,
  selector: string,
): void {
  collectContextMenuItems(element, selector)[0]?.focus({ preventScroll: true })
}
