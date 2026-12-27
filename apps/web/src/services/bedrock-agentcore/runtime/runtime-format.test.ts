import { describe, expect, it } from 'vitest';

import {
  formatCodeRuntime,
  formatServerProtocol,
  isTransitional,
  runtimeStatus,
  versionLabel,
} from './runtime-format';

describe('runtime-format', () => {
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

  it('should name the runtimes of code and keep an unknown one as it is', () => {
    expect(formatCodeRuntime('PYTHON_3_13')).toBe('Python 3.13');
    expect(formatCodeRuntime('NODE_22')).toBe('Node.js 22');
    expect(formatCodeRuntime('RUBY_4')).toBe('RUBY_4');
  });

  it('should spell AG-UI with its hyphen', () => {
    expect(formatServerProtocol('AGUI')).toBe('AG-UI');
    expect(formatServerProtocol(null)).toBe('-');
  });
});
