import { useAppStore } from '@/store'
import { detectLanguage } from '@/lib/language-detect'
import { joinPath } from '@/lib/path'
import {
  createRuntimePath,
  deleteRuntimePath,
  runtimePathExists,
  statRuntimePath,
  type RuntimeFileOperationArgs
} from '@/runtime/runtime-file-client'
import { getTabEntryFileOperationContext } from '@/components/tab-bar/tab-create-entry-local-path'
import { requestEditorFileSave } from '@/components/editor/editor-autosave'

export type CodingGuideWorkspace = {
  worktreeId: string
  worktreePath: string
  context: RuntimeFileOperationArgs
}

/** Why: file operations must carry the workspace's owner (local, SSH, remote, folder), so resolve it the way the tab bar's new-file entry does. */
export function resolveCodingGuideWorkspace(worktreeId: string): CodingGuideWorkspace {
  const state = useAppStore.getState()
  const worktree = state.getKnownWorktreeById(worktreeId)
  if (!worktree) {
    throw new Error('The workspace this guide was written for is not open.')
  }
  return {
    worktreeId,
    worktreePath: worktree.path,
    context: getTabEntryFileOperationContext(state, worktreeId, worktree.path)
  }
}

export function codingGuideFilePath(workspace: CodingGuideWorkspace, relativePath: string): string {
  return joinPath(workspace.worktreePath, relativePath)
}

export function codingGuideFileExists(
  workspace: CodingGuideWorkspace,
  relativePath: string
): Promise<boolean> {
  return runtimePathExists(workspace.context, codingGuideFilePath(workspace, relativePath))
}

function isExistsError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /\bEEXIST\b|already exists|file exists/i.test(message)
}

/** Create the file and any missing parent folders, one level at a time (each mkdir authorizes only its parent). */
export async function createCodingGuideFile(
  workspace: CodingGuideWorkspace,
  relativePath: string
): Promise<void> {
  let currentPath = workspace.worktreePath
  for (const segment of relativePath.split('/').slice(0, -1)) {
    currentPath = joinPath(currentPath, segment)
    try {
      await createRuntimePath(workspace.context, currentPath, 'directory')
    } catch (error) {
      if (!isExistsError(error)) {
        throw error
      }
      const stat = await statRuntimePath(workspace.context, currentPath)
      if (!stat.isDirectory) {
        throw new Error(`${currentPath} is not a folder.`)
      }
    }
  }
  await createRuntimePath(workspace.context, codingGuideFilePath(workspace, relativePath), 'file')
}

/** Bring the file to the front: workspace, editor tab, and its row in the file explorer. */
export function showCodingGuideFile(workspace: CodingGuideWorkspace, relativePath: string): string {
  const store = useAppStore.getState()
  const filePath = codingGuideFilePath(workspace, relativePath)
  store.setActiveWorktree(workspace.worktreeId)
  store.setActiveView('terminal')
  store.openFile({
    filePath,
    relativePath,
    worktreeId: workspace.worktreeId,
    language: detectLanguage(relativePath.split('/').pop() ?? relativePath),
    mode: 'edit'
  })
  store.setActiveTabType('editor')
  store.revealInExplorer(workspace.worktreeId, filePath)
  return filePath
}

export async function saveCodingGuideFile(filePath: string, content: string): Promise<void> {
  const file = useAppStore.getState().openFiles.find((open) => open.filePath === filePath)
  if (!file) {
    throw new Error('The file was closed before it could be saved.')
  }
  await requestEditorFileSave({ fileId: file.id, fallbackContent: content })
}

/** Undo a step that created a file: close its tab, then remove it from disk. */
export async function deleteCodingGuideFile(
  workspace: CodingGuideWorkspace,
  relativePath: string
): Promise<void> {
  const filePath = codingGuideFilePath(workspace, relativePath)
  const store = useAppStore.getState()
  const file = store.openFiles.find((open) => open.filePath === filePath)
  if (file) {
    store.closeFile(file.id)
  }
  await deleteRuntimePath(workspace.context, filePath)
}
