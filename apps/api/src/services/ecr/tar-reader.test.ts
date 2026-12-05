import { open } from 'node:fs/promises';
import { afterEach, describe, expect, it } from 'vitest';
import { readTarEntry, readTarIndex } from './tar-reader.js';
import { tarArchive, writeTemporaryArchive } from './test-archives.js';

const cleanUps: Array<() => Promise<void>> = [];

async function indexOf(archive: Buffer) {
  const { archivePath, cleanUp } = await writeTemporaryArchive(archive);
  cleanUps.push(cleanUp);
  const file = await open(archivePath, 'r');
  try {
    const entries = await readTarIndex(file);
    const contents = new Map<string, string>();
    for (const [name, entry] of entries) {
      contents.set(name, (await readTarEntry(file, entry)).toString('utf8'));
    }
    return contents;
  } finally {
    await file.close();
  }
}

afterEach(async () => {
  await Promise.all(cleanUps.splice(0).map((cleanUp) => cleanUp()));
});

describe('readTarIndex', () => {
  it('should list regular files with their content and skip directories', async () => {
    // Arrange
    const archive = tarArchive([
      { name: 'blobs/', content: '', type: '5' },
      { name: 'blobs/sha256/abc', content: 'layer bytes' },
      { name: './index.json', content: '{}' },
    ]);

    // Act
    const contents = await indexOf(archive);

    // Assert
    expect([...contents.entries()]).toEqual([
      ['blobs/sha256/abc', 'layer bytes'],
      ['index.json', '{}'],
    ]);
  });

  it('should take the name of the next entry from a pax path record', async () => {
    // Arrange
    const longName = `blobs/sha256/${'a'.repeat(120)}`;
    const record = ` path=${longName}\n`;
    const pax = `${record.length + String(record.length + 2).length}${record}`;
    const archive = tarArchive([
      { name: 'PaxHeaders/x', content: pax, type: 'x' },
      { name: longName.slice(0, 100), content: 'long' },
    ]);

    // Act
    const contents = await indexOf(archive);

    // Assert
    expect(contents.get(longName)).toBe('long');
  });

  it('should take the name of the next entry from a GNU long name entry', async () => {
    // Arrange
    const longName = `dir/${'b'.repeat(140)}.json`;
    const archive = tarArchive([
      { name: '././@LongLink', content: `${longName}\0`, type: 'L' },
      { name: longName.slice(0, 100), content: 'gnu' },
    ]);

    // Act
    const contents = await indexOf(archive);

    // Assert
    expect(contents.get(longName)).toBe('gnu');
  });

  it('should reject a file that is not a tar archive', async () => {
    // Arrange
    const notTar = Buffer.from('{"not":"a tar"}'.padEnd(1024, ' '));

    // Act
    const result = indexOf(notTar);

    // Assert
    await expect(result).rejects.toMatchObject({
      name: 'InvalidTarArchiveError',
      message: 'The file is not a tar archive.',
    });
  });

  it('should reject an archive whose last entry is cut off', async () => {
    // Arrange
    const archive = tarArchive([{ name: 'big.bin', content: Buffer.alloc(2048, 1) }]);
    const truncated = archive.subarray(0, 1024);

    // Act
    const result = indexOf(truncated);

    // Assert
    await expect(result).rejects.toMatchObject({ message: 'The tar archive is truncated.' });
  });
});
