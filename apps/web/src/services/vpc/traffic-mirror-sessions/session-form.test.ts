import { describe, expect, it } from 'vitest';

import { NEW_SESSION, toSessionDraft, toSessionSettings, validateSession } from './session-form';

const DRAFT = { ...NEW_SESSION, targetId: 'tmt-0a', filterId: 'tmf-0a' };

describe('toSessionSettings', () => {
  it('should leave the VNI and the packet length to AWS when they are empty', () => {
    expect(toSessionSettings(DRAFT)).toEqual({
      trafficMirrorTargetId: 'tmt-0a',
      trafficMirrorFilterId: 'tmf-0a',
      sessionNumber: 1,
      virtualNetworkId: null,
      packetLength: null,
      description: null,
    });
  });

  it('should keep VNI 0', () => {
    expect(toSessionSettings({ ...DRAFT, virtualNetworkId: '0' })?.virtualNetworkId).toBe(0);
  });

  it.each([
    [{ targetId: null }, 'targetId', 'Select a traffic mirror target.'],
    [{ filterId: null }, 'filterId', 'Select a traffic mirror filter.'],
    [{ sessionNumber: '' }, 'sessionNumber', 'Enter a whole number from 1 to 32766.'],
    [
      { virtualNetworkId: '16777216' },
      'virtualNetworkId',
      'Enter a whole number from 0 to 16777215.',
    ],
    [{ packetLength: '8501' }, 'packetLength', 'Enter a whole number from 1 to 8500.'],
  ])('should refuse %o', (change, field, message) => {
    const draft = { ...DRAFT, ...change };

    expect(validateSession(draft)).toMatchObject({ [field]: message });
    expect(toSessionSettings(draft)).toBeNull();
  });
});

describe('toSessionDraft', () => {
  it('should show what the session has, VNI 0 included', () => {
    const draft = toSessionDraft({
      trafficMirrorSessionId: 'tms-0a',
      name: null,
      description: null,
      networkInterfaceId: 'eni-0a',
      trafficMirrorTargetId: 'tmt-0a',
      trafficMirrorFilterId: 'tmf-0a',
      sessionNumber: 3,
      virtualNetworkId: 0,
      packetLength: null,
      ownerId: null,
      tags: [],
    });

    expect(draft).toEqual({ ...DRAFT, sessionNumber: '3', virtualNetworkId: '0' });
  });
});
