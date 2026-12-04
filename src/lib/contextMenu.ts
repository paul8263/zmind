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
