import { describe, expect, it } from 'vitest';

import {
  formatServerProtocol,
  isTransitional,
  runtimeStatus,
  versionLabel,
  versionNumbers,
} from './runtime-format';

describe('runtime-format', () => {
  it('should list every version from the latest down to 1', () => {
    expect(versionNumbers('3')).toEqual(['3', '2', '1']);
    expect(versionNumbers('')).toEqual([]);
  });

  it('should mark the latest version', () => {
    expect(versionLabel('3', '3')).toBe('Version 3 (latest)');
    expect(versionLabel('2', '3')).toBe('Version 2');
  });

  it('should treat creating, updating and deleting as transitional', () => {
    expect(['CREATING', 'UPDATING', 'DELETING', 'READY', null].map(isTransitional)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
  });

  it('should label the statuses and keep an unknown one as it is', () => {
    expect(runtimeStatus('CREATE_FAILED')).toEqual({ type: 'error', label: 'Create failed' });
    expect(runtimeStatus('PAUSED')).toEqual({ type: 'info', label: 'PAUSED' });
    expect(runtimeStatus(null)).toBeNull();
  });

  it('should spell AG-UI with its hyphen', () => {
    expect(formatServerProtocol('AGUI')).toBe('AG-UI');
    expect(formatServerProtocol(null)).toBe('-');
  });
});
