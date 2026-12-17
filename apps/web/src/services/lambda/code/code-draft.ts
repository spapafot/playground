import type { CodeChanges, FunctionCode } from '../lambda-types';

const MAX_PATH_LENGTH = 512;

export interface DraftFile {
  path: string;
  /** Where the deployed package has it; null for a new file. */
  deployedPath: string | null;
  /** Null for a file the editor can't open. It can still be renamed and deleted. */
  content: string | null;
  deployedContent: string | null;
  /** "binary" or "too large to open" when there is no content. */
  note?: string;
}

/** The files of the editor, with what changed since the last deploy. */
export interface CodeDraft {
  files: DraftFile[];
  deletedPaths: string[];
}

function sortFiles(files: DraftFile[]): DraftFile[] {
  return [...files].sort((a, b) => a.path.localeCompare(b.path));
}

export function toCodeDraft(code: FunctionCode): CodeDraft {
  return {
    files: sortFiles([
      ...code.files.map(({ path, content }) => ({
        path,
        deployedPath: path,
        content,
        deployedContent: content,
      })),
      ...code.omittedFiles.map(({ path, reason }) => ({
        path,
        deployedPath: path,
        content: null,
        deployedContent: null,
        note: reason === 'binary' ? 'binary' : 'too large to open',
      })),
    ]),
    deletedPaths: [],
  };
}

export function isFileChanged(file: DraftFile): boolean {
  return file.path !== file.deployedPath || file.content !== file.deployedContent;
}

export function hasChanges(draft: CodeDraft): boolean {
  return draft.deletedPaths.length > 0 || draft.files.some(isFileChanged);
}

export function setFileContent(draft: CodeDraft, path: string, content: string): CodeDraft {
  return {
    ...draft,
    files: draft.files.map((file) => (file.path === path ? { ...file, content } : file)),
  };
}

export function addFile(draft: CodeDraft, path: string): CodeDraft {
  const file: DraftFile = { path, deployedPath: null, content: '', deployedContent: null };
  return { ...draft, files: sortFiles([...draft.files, file]) };
}

export function renameFile(draft: CodeDraft, path: string, newPath: string): CodeDraft {
  return {
    ...draft,
    files: sortFiles(
      draft.files.map((file) => (file.path === path ? { ...file, path: newPath } : file)),
    ),
  };
}

export function deleteFile(draft: CodeDraft, path: string): CodeDraft {
  const deployedPath = draft.files.find((file) => file.path === path)?.deployedPath;
  return {
    files: draft.files.filter((file) => file.path !== path),
    deletedPaths: deployedPath ? [...draft.deletedPaths, deployedPath] : draft.deletedPaths,
  };
}

/** Why a path can't be used for a new or renamed file. */
export function validateFilePath(path: string, draft: CodeDraft): string | undefined {
  const segments = path.split('/');
  if (path.trim() === '') return 'Enter a file name.';
  if (
    path.length > MAX_PATH_LENGTH ||
    path.includes('\\') ||
    segments.some((segment) => segment === '' || segment === '..')
  ) {
    return 'Use a relative path with forward slashes, for example lib/util.mjs.';
  }
  return draft.files.some((file) => file.path === path)
    ? `${path} already exists in the package.`
    : undefined;
}

/** The deploy request: empty parts are left out. */
export function toCodeChanges({ files, deletedPaths }: CodeDraft): CodeChanges {
  const written = files.flatMap(({ path, content, deployedContent }) =>
    content !== null && content !== deployedContent ? [{ path, content }] : [],
  );
  const renamed = files.flatMap(({ path, deployedPath }) =>
    deployedPath !== null && deployedPath !== path ? [{ from: deployedPath, to: path }] : [],
  );
  return {
    files: written.length > 0 ? written : undefined,
    renamedPaths: renamed.length > 0 ? renamed : undefined,
    deletedPaths: deletedPaths.length > 0 ? deletedPaths : undefined,
  };
}
