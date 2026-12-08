import { describe, expect, it } from 'vitest';

import {
  parseCommand,
  toContainerOverrides,
  toOverrideDrafts,
  validateOverrides,
  type ContainerOverrideDraft,
} from './TaskOverridesSection';

describe('parseCommand', () => {
  it('should split the command at commas and trim each part', () => {
    // Arrange
    const command = 'sh, -c,echo hello ';

    // Act
    const parts = parseCommand(command);

    // Assert
    expect(parts).toEqual(['sh', '-c', 'echo hello']);
  });

  it('should return no parts for a blank command', () => {
    // Arrange
    const command = '   ';

    // Act
    const parts = parseCommand(command);

    // Assert
    expect(parts).toEqual([]);
  });
});

describe('validateOverrides', () => {
  it('should ask for a name and refuse a repeated one, per container', () => {
    // Arrange
    const drafts: ContainerOverrideDraft[] = [
      {
        name: 'web',
        command: '',
        environment: [
          { name: 'MODE', value: 'a' },
          { name: ' ', value: 'b' },
          { name: 'MODE ', value: 'c' },
        ],
      },
      { name: 'sidecar', command: '', environment: [{ name: 'MODE', value: 'd' }] },
    ];

    // Act
    const errors = validateOverrides(drafts);

    // Assert
    expect(errors).toEqual([
      ['', 'Enter a variable name.', 'Variable names must be unique.'],
      [''],
    ]);
  });
});

describe('toContainerOverrides', () => {
  it('should drop the containers without overrides and the empty parts of the others', () => {
    // Arrange
    const drafts: ContainerOverrideDraft[] = [
      ...toOverrideDrafts(['untouched']),
      { name: 'command-only', command: 'sleep,5', environment: [] },
      { name: 'env-only', command: '', environment: [{ name: ' MODE ', value: 'test' }] },
    ];

    // Act
    const overrides = toContainerOverrides(drafts);

    // Assert
    expect(overrides).toEqual([
      { name: 'command-only', command: ['sleep', '5'], environment: undefined },
      { name: 'env-only', command: undefined, environment: [{ name: 'MODE', value: 'test' }] },
    ]);
  });

  it('should return nothing when no container is overridden', () => {
    // Arrange
    const drafts = toOverrideDrafts(['web', 'sidecar']);

    // Act
    const overrides = toContainerOverrides(drafts);

    // Assert
    expect(overrides).toEqual([]);
  });
});
