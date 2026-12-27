import { describe, expect, it } from 'vitest';

import {
  bucketNameError,
  datedSnapshotName,
  diskSizeError,
  formatBytes,
  formatDiskPrice,
  nextDiskName,
  nextFreeDiskPath,
  randomBucketName,
  splitPrefix,
} from './storage-format';

describe('storage-format', () => {
  describe('randomBucketName', () => {
    it('should add six lower-case letters to "bucket-"', () => {
      // Arrange
      const values = [0, 0.5, 0.99, 0.1, 0.2, 0.3];
      let call = 0;

      // Act
      const name = randomBucketName(() => values[call++] ?? 0);

      // Assert
      expect(name).toBe('bucket-anzcfh');
    });

    it('should always make a valid bucket name', () => {
      // Act
      const name = randomBucketName();

      // Assert
      expect(name).toMatch(/^bucket-[a-z]{6}$/);
      expect(bucketNameError(name, [])).toBeNull();
    });
  });

  describe('bucketNameError', () => {
    it.each(['Bucket-1', 'ab', '-bucket', 'bucket-', 'my_bucket', 'a'.repeat(55)])(
      'should refuse "%s"',
      (name) => {
        expect(bucketNameError(name, [])).toMatch(/must be 3 to 54 lower-case/);
      },
    );

    it('should refuse an empty name and a taken one', () => {
      expect(bucketNameError('', [])).toBe('Enter a bucket name.');
      expect(bucketNameError('lc-ls-st-b', ['lc-ls-st-b'])).toBe(
        'A bucket named lc-ls-st-b already exists.',
      );
    });
  });

  describe('nextDiskName', () => {
    it('should take the first "Disk-<n>" no disk uses, ignoring case', () => {
      expect(nextDiskName([])).toBe('Disk-1');
      expect(nextDiskName(['disk-1', 'Disk-2', 'Disk-4'])).toBe('Disk-3');
    });
  });

  describe('formatDiskPrice', () => {
    it.each([
      [8, '0.80 USD'],
      [256, '25.60 USD'],
      [16_384, '1,638.40 USD'],
    ])('should price %i GB at 0.10 USD per GB', (size, price) => {
      expect(formatDiskPrice(size)).toBe(price);
    });
  });

  describe('diskSizeError', () => {
    it('should accept whole sizes from 8 to 16,384 GB', () => {
      expect(diskSizeError('8')).toBeNull();
      expect(diskSizeError('16384')).toBeNull();
    });

    it.each(['', '7', '16385', '8.5', 'ten'])('should refuse "%s"', (size) => {
      expect(diskSizeError(size)).toBe('Enter a whole number of GB from 8 to 16,384.');
    });

    it('should start at the snapshot size for a disk from a snapshot', () => {
      expect(diskSizeError('16', 32)).toBe('Enter a whole number of GB from 32 to 16,384.');
      expect(diskSizeError('32', 32)).toBeNull();
    });
  });

  describe('nextFreeDiskPath', () => {
    it('should start at /dev/xvdf and skip used paths', () => {
      expect(nextFreeDiskPath([])).toBe('/dev/xvdf');
      expect(nextFreeDiskPath(['/dev/xvdf', null, '/dev/xvdg'])).toBe('/dev/xvdh');
    });

    it('should fall back to /dev/xvdb after /dev/xvdp and answer null when all are used', () => {
      // Arrange
      const late = [...'fghijklmnop'].map((letter) => `/dev/xvd${letter}`);
      const all = [...late, ...[...'bcde'].map((letter) => `/dev/xvd${letter}`)];

      // Act and assert
      expect(nextFreeDiskPath(late)).toBe('/dev/xvdb');
      expect(nextFreeDiskPath(all)).toBeNull();
    });
  });

  describe('formatBytes', () => {
    it.each([
      [0, '0 B'],
      [11, '11 B'],
      [2048, '2 KB'],
      [1_572_864, '1.5 MB'],
    ])('should format %i bytes as "%s"', (bytes, text) => {
      expect(formatBytes(bytes)).toBe(text);
    });
  });

  describe('datedSnapshotName', () => {
    it.each([
      ['Disk-1', 'Disk-1-2026-12-27'],
      ['d'.repeat(255), `${'d'.repeat(244)}-2026-12-27`],
    ])('should add the date to %s within 255 characters', (resourceName, name) => {
      expect(datedSnapshotName(resourceName, '2026-12-27')).toBe(name);
    });
  });

  describe('splitPrefix', () => {
    it('should give each folder of a prefix with its own prefix', () => {
      expect(splitPrefix('docs/2026/')).toEqual([
        { name: 'docs', prefix: 'docs/' },
        { name: '2026', prefix: 'docs/2026/' },
      ]);
      expect(splitPrefix('')).toEqual([]);
    });
  });
});
