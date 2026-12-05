import { describe, expect, it } from 'vitest';

import { migrateLegacyStorageKeys } from './legacy-storage';

describe('migrateLegacyStorageKeys', () => {
  it('should copy a legacy key to its playground key and remove the legacy key', () => {
    // Arrange
    window.localStorage.setItem('localcloud.recentlyVisitedServices', '["s3","sqs"]');

    // Act
    migrateLegacyStorageKeys();

    // Assert
    expect(window.localStorage.getItem('playground.recentlyVisitedServices')).toBe('["s3","sqs"]');
    expect(window.localStorage.getItem('localcloud.recentlyVisitedServices')).toBeNull();
  });

  it('should keep the value of the playground key when both keys exist', () => {
    // Arrange
    window.localStorage.setItem('localcloud.consoleHomeLayout', 'old layout');
    window.localStorage.setItem('playground.consoleHomeLayout', 'new layout');

    // Act
    migrateLegacyStorageKeys();

    // Assert
    expect(window.localStorage.getItem('playground.consoleHomeLayout')).toBe('new layout');
    expect(window.localStorage.getItem('localcloud.consoleHomeLayout')).toBeNull();
  });

  it('should move every key under a legacy prefix such as the Lambda test events', () => {
    // Arrange
    window.localStorage.setItem('localcloud.lambda.test-events.orders', '[{"name":"first"}]');
    window.localStorage.setItem('localcloud.lambda.test-events.billing', '[{"name":"second"}]');

    // Act
    migrateLegacyStorageKeys();

    // Assert
    expect(window.localStorage.getItem('playground.lambda.test-events.orders')).toBe(
      '[{"name":"first"}]',
    );
    expect(window.localStorage.getItem('playground.lambda.test-events.billing')).toBe(
      '[{"name":"second"}]',
    );
    expect(window.localStorage.length).toBe(2);
  });

  it('should leave keys of other prefixes alone', () => {
    // Arrange
    window.localStorage.setItem('other.setting', 'kept');

    // Act
    migrateLegacyStorageKeys();

    // Assert
    expect(window.localStorage.getItem('other.setting')).toBe('kept');
    expect(window.localStorage.length).toBe(1);
  });

  it('should do nothing when the storage throws', () => {
    // Arrange
    const brokenStorage = {
      get length(): number {
        throw new Error('The storage is disabled');
      },
    } as unknown as Storage;

    // Act and assert
    expect(() => migrateLegacyStorageKeys(brokenStorage)).not.toThrow();
  });
});
