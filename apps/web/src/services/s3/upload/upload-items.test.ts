import { describe, expect, it } from 'vitest';

import {
  buildObjectKey,
  createUploadItem,
  formatItemsCounter,
  formatUploadShare,
  mergeUploadItems,
  summarizeUploads,
  type UploadEntry,
  type UploadItem,
} from './upload-items';
import { runWithConcurrency } from './use-upload-queue';

function createItem(relativePath: string, content = 'hello'): UploadItem {
  const fileName = relativePath.split('/').pop() ?? relativePath;
  return createUploadItem({ file: new File([content], fileName), relativePath });
}

describe('createUploadItem', () => {
  it('should split a relative path into the folder and the file name', () => {
    // Arrange
    const file = new File(['x'], 'cat.jpg');

    // Act
    const item = createUploadItem({ file, relativePath: '/photos/2026/cat.jpg' });

    // Assert
    expect(item.name).toBe('cat.jpg');
    expect(item.folder).toBe('photos/2026/');
    expect(item.id).toBe('photos/2026/cat.jpg');
  });

  it('should leave the folder empty when the file is not inside a folder', () => {
    // Arrange
    const file = new File(['x'], 'cat.jpg');

    // Act
    const item = createUploadItem({ file, relativePath: 'cat.jpg' });

    // Assert
    expect(item.folder).toBe('');
  });
});

describe('mergeUploadItems', () => {
  it('should replace an item when the same relative path is added again', () => {
    // Arrange
    const current = [createItem('a.txt', 'old'), createItem('b.txt')];
    const added = [createItem('a.txt', 'newer')];

    // Act
    const merged = mergeUploadItems(current, added);

    // Assert
    expect(merged.map((item) => item.id)).toEqual(['b.txt', 'a.txt']);
    expect(merged[1]?.file.size).toBe('newer'.length);
  });
});

describe('buildObjectKey', () => {
  it('should join the destination prefix, the relative folder and the file name', () => {
    // Arrange
    const item = createItem('photos/cat.jpg');

    // Act
    const key = buildObjectKey('uploads/', item);

    // Assert
    expect(key).toBe('uploads/photos/cat.jpg');
  });
});

describe('formatItemsCounter', () => {
  it('should show the file count and the total size', () => {
    // Arrange
    const items = [createItem('a.txt', 'a'.repeat(1024)), createItem('b.txt', 'b'.repeat(512))];

    // Act
    const counter = formatItemsCounter(items);

    // Assert
    expect(counter).toBe('(2 total, 1.5 KB)');
  });
});

describe('summarizeUploads and formatUploadShare', () => {
  it('should report the succeeded and failed shares of the total size', () => {
    // Arrange
    const entries: UploadEntry[] = [
      { item: createItem('a.txt', 'a'.repeat(300)), status: 'succeeded', errorMessage: null },
      { item: createItem('b.txt', 'b'.repeat(100)), status: 'failed', errorMessage: 'Denied' },
      { item: createItem('c.txt', ''), status: 'pending', errorMessage: null },
    ];

    // Act
    const summary = summarizeUploads(entries);

    // Assert
    expect(summary.completedCount).toBe(2);
    expect(formatUploadShare(summary.succeededCount, summary.succeededBytes, summary)).toBe(
      '1 file, 300.0 B (75.00%)',
    );
    expect(formatUploadShare(summary.failedCount, summary.failedBytes, summary)).toBe(
      '1 file, 100.0 B (25.00%)',
    );
  });

  it('should print zero files as "0 files, 0 B (0%)"', () => {
    // Arrange
    const summary = summarizeUploads([
      { item: createItem('a.txt'), status: 'succeeded', errorMessage: null },
    ]);

    // Act
    const failedShare = formatUploadShare(summary.failedCount, summary.failedBytes, summary);

    // Assert
    expect(failedShare).toBe('0 files, 0 B (0%)');
  });
});

describe('runWithConcurrency', () => {
  it('should run every task without exceeding the concurrency limit', async () => {
    // Arrange
    const limit = 3;
    const processed: number[] = [];
    let activeCount = 0;
    let peakActiveCount = 0;
    const task = async (item: number): Promise<void> => {
      activeCount += 1;
      peakActiveCount = Math.max(peakActiveCount, activeCount);
      await Promise.resolve();
      processed.push(item);
      activeCount -= 1;
    };

    // Act
    await runWithConcurrency([1, 2, 3, 4, 5, 6, 7], limit, task);

    // Assert
    expect(processed.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(peakActiveCount).toBe(limit);
  });
});
