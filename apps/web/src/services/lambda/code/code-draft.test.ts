import { describe, expect, it } from 'vitest';

import { createFunctionCode } from '../lambda-test-data';
import {
  addFile,
  deleteFile,
  hasChanges,
  renameFile,
  setFileContent,
  toCodeChanges,
  toCodeDraft,
  validateFilePath,
} from './code-draft';

const draft = toCodeDraft(
  createFunctionCode({
    files: [{ path: 'index.mjs', content: 'old', size: 3 }],
    omittedFiles: [{ path: 'native.node', size: 3, reason: 'binary' }],
  }),
);

describe('code draft', () => {
  it('should have no changes after loading, or after an edit that was undone', () => {
    const edited = setFileContent(draft, 'index.mjs', 'new');

    expect(hasChanges(draft)).toBe(false);
    expect(hasChanges(edited)).toBe(true);
    expect(hasChanges(setFileContent(edited, 'index.mjs', 'old'))).toBe(false);
  });

  it('should deploy a renamed file with its new content', () => {
    const renamed = renameFile(draft, 'index.mjs', 'app.mjs');

    expect(toCodeChanges(setFileContent(renamed, 'app.mjs', 'new'))).toEqual({
      files: [{ path: 'app.mjs', content: 'new' }],
      renamedPaths: [{ from: 'index.mjs', to: 'app.mjs' }],
    });
  });

  it('should rename and delete a binary file without its content', () => {
    expect(toCodeChanges(renameFile(draft, 'native.node', 'lib/native.node'))).toEqual({
      renamedPaths: [{ from: 'native.node', to: 'lib/native.node' }],
    });
    expect(toCodeChanges(deleteFile(draft, 'native.node'))).toEqual({
      deletedPaths: ['native.node'],
    });
  });

  it('should delete a renamed file under its deployed name', () => {
    const renamed = renameFile(draft, 'index.mjs', 'app.mjs');

    expect(toCodeChanges(deleteFile(renamed, 'app.mjs'))).toEqual({
      deletedPaths: ['index.mjs'],
    });
  });

  it('should forget a new file that was deleted before the deploy', () => {
    expect(hasChanges(deleteFile(addFile(draft, 'util.mjs'), 'util.mjs'))).toBe(false);
  });

  it('should deploy an empty new file', () => {
    expect(toCodeChanges(addFile(draft, 'util.mjs'))).toEqual({
      files: [{ path: 'util.mjs', content: '' }],
    });
  });

  it.each(['', '/index.mjs', 'lib//a.mjs', '../a.mjs', 'lib\\a.mjs', 'index.mjs'])(
    'should refuse the path "%s"',
    (path) => {
      expect(validateFilePath(path, draft)).toBeDefined();
    },
  );
});
