let lastCommand = { id: '', at: 0 }

/** Runs a command once when the native menu and the webview both handle the same accelerator. */
export function runCommand(id: string, run: () => void) {
  const now = performance.now()
  if (lastCommand.id === id && now - lastCommand.at < 80) return

  lastCommand = { id, at: now }
  run()
}
