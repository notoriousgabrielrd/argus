import type { editor } from 'monaco-editor'

// Why: the coding guide types into whichever editor shows a file, and the instance otherwise lives only in a component ref.
const mountedEditors = new Map<string, Set<editor.IStandaloneCodeEditor>>()
const mountListeners = new Set<() => void>()

export function registerMountedMonacoEditor(
  filePath: string,
  instance: editor.IStandaloneCodeEditor
): () => void {
  const instances = mountedEditors.get(filePath) ?? new Set()
  instances.add(instance)
  mountedEditors.set(filePath, instances)
  for (const listener of mountListeners) {
    listener()
  }
  return () => {
    instances.delete(instance)
    if (instances.size === 0 && mountedEditors.get(filePath) === instances) {
      mountedEditors.delete(filePath)
    }
  }
}

export function getMountedMonacoEditor(filePath: string): editor.IStandaloneCodeEditor | null {
  const instances = mountedEditors.get(filePath)
  if (!instances) {
    return null
  }
  // Last mounted wins: a split shows the same model, and the newest pane is the one just opened.
  return [...instances].at(-1) ?? null
}

export function waitForMountedMonacoEditor(
  filePath: string,
  timeoutMs: number
): Promise<editor.IStandaloneCodeEditor | null> {
  const mounted = getMountedMonacoEditor(filePath)
  if (mounted) {
    return Promise.resolve(mounted)
  }
  return new Promise((resolve) => {
    const finish = (instance: editor.IStandaloneCodeEditor | null): void => {
      window.clearTimeout(timer)
      mountListeners.delete(onMount)
      resolve(instance)
    }
    const onMount = (): void => {
      const instance = getMountedMonacoEditor(filePath)
      if (instance) {
        finish(instance)
      }
    }
    const timer = window.setTimeout(() => finish(null), timeoutMs)
    mountListeners.add(onMount)
  })
}
