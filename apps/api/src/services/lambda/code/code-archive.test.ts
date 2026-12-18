import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { applyChanges, buildArchive, MAX_TEXT_FILE_BYTES, readArchive } from './code-archive.js';

const BINARY_BYTES = new Uint8Array([0, 159, 146, 150]);

describe('readArchive', () => {
  it('should list the text files sorted by path with their content and size', () => {
    // Arrange
    const archive = zipSync({
      'lib/util.mjs': strToU8('export const a = 1;\n'),
      'index.mjs': strToU8('export const handler = 1;\n'),
    });

    // Act
    const contents = readArchive(archive);

    // Assert
    expect(contents.files).toEqual([
      { path: 'index.mjs', content: 'export const handler = 1;\n', size: 26 },
      { path: 'lib/util.mjs', content: 'export const a = 1;\n', size: 20 },
    ]);
    expect(contents.omittedFiles).toEqual([]);
  });

  it('should omit binary files and text files over the size limit', () => {
    // Arrange
    const archive = zipSync({
      'native.so': BINARY_BYTES,
      'big.txt': strToU8('x'.repeat(MAX_TEXT_FILE_BYTES + 1)),
      'index.py': strToU8('print(1)\n'),
    });

    // Act
    const contents = readArchive(archive);

    // Assert
    expect(contents.files.map((file) => file.path)).toEqual(['index.py']);
    expect(contents.omittedFiles).toEqual([
      { path: 'big.txt', size: MAX_TEXT_FILE_BYTES + 1, reason: 'too-large' },
      { path: 'native.so', size: BINARY_BYTES.byteLength, reason: 'binary' },
    ]);
  });

  it('should skip directory entries', () => {
    // Arrange
    const archive = zipSync({ 'lib/': new Uint8Array(), 'lib/a.py': strToU8('a = 1\n') });

    // Act
    const contents = readArchive(archive);

    // Assert
    expect(contents.files.map((file) => file.path)).toEqual(['lib/a.py']);
  });
});

describe('buildArchive', () => {
  it('should build a package that reads back to the same files', () => {
    // Arrange
    const files = [
      { path: 'lambda_function.py', content: 'def lambda_handler(e, c):\n    return 1\n' },
    ];

    // Act
    const contents = readArchive(buildArchive(files));

    // Assert
    expect(contents.files.map(({ path, content }) => ({ path, content }))).toEqual(files);
  });
});

describe('applyChanges', () => {
  it('should overwrite the changed files and keep every other entry', () => {
    // Arrange
    const archive = zipSync({
      'index.mjs': strToU8('old'),
      'native.node': BINARY_BYTES,
      'other.mjs': strToU8('unchanged'),
    });

    // Act
    const entries = unzipSync(
      applyChanges(archive, {
        files: [
          { path: 'index.mjs', content: 'new' },
          { path: 'added.mjs', content: 'added' },
        ],
        renamedPaths: [],
        deletedPaths: [],
      }),
    );

    // Assert
    expect(strFromU8(entries['index.mjs'] ?? new Uint8Array())).toBe('new');
    expect(strFromU8(entries['added.mjs'] ?? new Uint8Array())).toBe('added');
    expect(strFromU8(entries['other.mjs'] ?? new Uint8Array())).toBe('unchanged');
    expect(entries['native.node']).toEqual(BINARY_BYTES);
  });

  it('should rename and delete entries, binary files included', () => {
    // Arrange
    const archive = zipSync({
      'index.mjs': strToU8('old'),
      'native.node': BINARY_BYTES,
      'notes.txt': strToU8('notes'),
    });

    // Act
    const entries = unzipSync(
      applyChanges(archive, {
        files: [{ path: 'index.mjs', content: 'a new file under an old name' }],
        renamedPaths: [
          { from: 'index.mjs', to: 'lib/index.mjs' },
          { from: 'native.node', to: 'lib/native.node' },
        ],
        deletedPaths: ['notes.txt'],
      }),
    );

    // Assert
    expect(Object.keys(entries).sort()).toEqual(['index.mjs', 'lib/index.mjs', 'lib/native.node']);
    expect(strFromU8(entries['lib/index.mjs'] ?? new Uint8Array())).toBe('old');
    expect(entries['lib/native.node']).toEqual(BINARY_BYTES);
  });
});
