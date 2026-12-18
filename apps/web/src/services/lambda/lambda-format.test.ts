import { describe, expect, it } from 'vitest';

import { findHandlerFile, formatExecutionOutput } from './code/execution-output';
import {
  editorLanguageFor,
  formatPackageSize,
  formatRelativeTime,
  formatTimeout,
  roleNameFromArn,
  runtimeLabel,
} from './lambda-format';
import { createInvocationResult } from './lambda-test-data';

describe('runtimeLabel', () => {
  it.each([
    ['nodejs22.x', 'Node.js 22.x'],
    ['python3.13', 'Python 3.13'],
    ['java21', 'java21'],
  ])('should label %s as %s', (runtime, label) => {
    expect(runtimeLabel(runtime)).toBe(label);
  });

  it('should show "-" for image functions without a runtime', () => {
    expect(runtimeLabel(null)).toBe('-');
  });
});

describe('formatPackageSize', () => {
  it.each([
    [0, '0 bytes'],
    [1, '1 byte'],
    [263, '263 bytes'],
    [2458, '2.4 kB'],
    [40_055_603, '38.2 MB'],
  ])('should show %i bytes as %s', (bytes, text) => {
    expect(formatPackageSize(bytes)).toBe(text);
  });
});

describe('formatTimeout', () => {
  it.each([
    [3, '3 sec'],
    [60, '1 min'],
    [300, '5 mins'],
    [90, '1 min 30 sec'],
  ])('should format %i seconds as %s', (seconds, text) => {
    expect(formatTimeout(seconds)).toBe(text);
  });
});

describe('formatRelativeTime', () => {
  it('should say how long ago a date was in the largest whole unit', () => {
    const now = Date.parse('2026-11-14T12:00:00Z');
    expect(formatRelativeTime('2026-11-14T11:57:00Z', now)).toBe('3 minutes ago');
    expect(formatRelativeTime('2026-11-07T12:00:00Z', now)).toBe('1 week ago');
  });
});

describe('editorLanguageFor', () => {
  it('should pick the editor mode from the file extension', () => {
    expect(editorLanguageFor('index.mjs')).toBe('javascript');
    expect(editorLanguageFor('lambda_function.py')).toBe('python');
    expect(editorLanguageFor('package.json')).toBe('json');
    expect(editorLanguageFor('README.md')).toBe('text');
  });
});

describe('roleNameFromArn', () => {
  it('should drop the role path', () => {
    expect(roleNameFromArn('arn:aws:iam::000000000000:role/service-role/my-role')).toBe('my-role');
  });
});

describe('findHandlerFile', () => {
  it('should find the file the handler setting names', () => {
    expect(findHandlerFile('app.main', ['lib/app.py', 'app.py'])).toBe('app.py');
    expect(findHandlerFile('index.handler', ['index.mjs', 'util.mjs'])).toBe('index.mjs');
  });
});

describe('formatExecutionOutput', () => {
  it('should write the console layout of the execution results', () => {
    // Arrange
    const result = createInvocationResult({ payload: '{"ok":true}' });

    // Act
    const output = formatExecutionOutput(result, 'my-event');

    // Assert
    const lines = output.split('\n');
    expect(lines.slice(0, 5)).toEqual([
      'Status: Succeeded',
      'Test Event Name: my-event',
      '',
      'Response:',
      '{',
    ]);
    expect(output).toContain('The area below shows the last 4 KB of the execution log.');
    expect(lines[lines.length - 1]).toBe(`Request ID: ${result.requestId}`);
  });

  it('should report Failed when the function threw', () => {
    const output = formatExecutionOutput(
      createInvocationResult({ functionError: 'Unhandled' }),
      'x',
    );
    expect(output.startsWith('Status: Failed')).toBe(true);
  });
});
