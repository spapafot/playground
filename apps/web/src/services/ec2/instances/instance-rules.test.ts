import { describe, expect, it } from 'vitest';

import {
  canChangeState,
  isSettling,
  stateChangeBlocker,
  summarizeStatusChecks,
} from './instance-rules';
import { createInstanceSummary } from './instances-test-data';

describe('instance rules', () => {
  describe('canChangeState', () => {
    it('should allow only the items the captured menu enables for a running instance', () => {
      // Arrange
      const running = [createInstanceSummary({ state: 'running' })];

      // Act
      const enabled = (['stop', 'start', 'reboot', 'hibernate', 'terminate'] as const).filter(
        (action) => canChangeState(action, running),
      );

      // Assert
      expect(enabled).toEqual(['stop', 'reboot', 'terminate']);
    });

    it('should allow hibernation only for instances launched with it', () => {
      // Arrange
      const configured = createInstanceSummary({ hibernationConfigured: true });

      // Act + Assert
      expect(canChangeState('hibernate', [configured])).toBe(true);
      expect(canChangeState('hibernate', [configured, createInstanceSummary()])).toBe(false);
    });

    it('should allow nothing without a selection or for a terminated instance', () => {
      // Arrange
      const terminated = [createInstanceSummary({ state: 'terminated' })];

      // Act + Assert
      expect(canChangeState('stop', [])).toBe(false);
      expect(canChangeState('terminate', terminated)).toBe(false);
      expect(canChangeState('start', terminated)).toBe(false);
    });
  });

  describe('stateChangeBlocker', () => {
    it('should say what one instance or every selected instance needs', () => {
      const running = createInstanceSummary();
      const stopped = createInstanceSummary({ state: 'stopped' });

      expect(stateChangeBlocker('start', [running])).toBe(
        'This action is available when the instance is stopped.',
      );
      expect(stateChangeBlocker('stop', [running, stopped])).toBe(
        'This action is available when every selected instance is running.',
      );
    });

    it('should say nothing for an action that is on or without a selection', () => {
      expect(stateChangeBlocker('stop', [createInstanceSummary()])).toBeUndefined();
      expect(stateChangeBlocker('stop', [])).toBeUndefined();
    });
  });

  describe('summarizeStatusChecks', () => {
    it('should count passed checks out of two', () => {
      expect(
        summarizeStatusChecks('running', { systemStatus: 'ok', instanceStatus: 'ok' }),
      ).toEqual({ type: 'success', text: '2/2 checks passed' });
      expect(
        summarizeStatusChecks('running', { systemStatus: 'ok', instanceStatus: 'impaired' }),
      ).toEqual({ type: 'error', text: '1/2 checks passed' });
    });

    it('should say Initializing while a check settles and nothing when not running', () => {
      expect(
        summarizeStatusChecks('running', { systemStatus: 'initializing', instanceStatus: 'ok' }),
      ).toEqual({ type: 'pending', text: 'Initializing' });
      expect(
        summarizeStatusChecks('stopped', { systemStatus: 'ok', instanceStatus: 'ok' }),
      ).toBeNull();
    });
  });

  describe('isSettling', () => {
    it('should poll during transitions and while the checks initialize', () => {
      expect(isSettling(createInstanceSummary({ state: 'pending' }))).toBe(true);
      expect(isSettling(createInstanceSummary({ state: 'shutting-down' }))).toBe(true);
      expect(
        isSettling(
          createInstanceSummary({
            statusChecks: { systemStatus: 'initializing', instanceStatus: 'initializing' },
          }),
        ),
      ).toBe(true);
      expect(isSettling(createInstanceSummary())).toBe(false);
      expect(isSettling(createInstanceSummary({ state: 'stopped' }))).toBe(false);
    });
  });
});
