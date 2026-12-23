import { describe, expect, it } from 'vitest';

import { createHost, HOST_ID } from '../dedicated-hosts/dedicated-hosts-test-data';
import { EMPTY_SPOT_DRAFT } from './launch-advanced';
import {
  createLaunchDraft,
  settingsOverrides,
  toLaunchSettings,
  type LaunchDraft,
} from './launch-draft';
import { validateHost } from './launch-host';

function hostDraft(overrides: Partial<LaunchDraft> = {}): LaunchDraft {
  return {
    ...createLaunchDraft('launch'),
    instanceType: 'm5.large',
    tenancy: 'host',
    hostId: HOST_ID,
    ...overrides,
  };
}

function hostError(
  overrides: Partial<LaunchDraft> = {},
  context: Partial<Parameters<typeof validateHost>[1]> = {},
): string | undefined {
  return validateHost(hostDraft(overrides), {
    hosts: [createHost()],
    subnetZone: 'us-east-1a',
    isLaunch: true,
    ...context,
  });
}

describe('launch onto a Dedicated Host', () => {
  it('should accept a host that fits, and any draft without the host tenancy', () => {
    expect(hostError()).toBeUndefined();
    expect(hostError({ tenancy: 'dedicated', hostId: null })).toBeUndefined();
    expect(hostError({}, { subnetZone: null })).toBeUndefined();
  });

  it('should name what does not fit, because the emulator starts the instance anyway', () => {
    const cannotHold = 'The Dedicated Host cannot hold this instance. Select another one.';

    expect(hostError({ hostId: null })).toBe('Select a Dedicated Host.');
    expect(hostError({ instanceType: 'm5.xlarge' })).toBe(cannotHold);
    expect(hostError({}, { hosts: [] })).toBe(cannotHold);
    expect(hostError({}, { subnetZone: 'us-east-1b' })).toBe(
      'The Dedicated Host is in us-east-1a. Select a subnet in that zone.',
    );
    expect(hostError({ spot: EMPTY_SPOT_DRAFT })).toBe(
      'A Spot Instance cannot run on a Dedicated Host.',
    );
    expect(hostError({ placementGroupName: 'web' })).toBe(
      'An instance on a Dedicated Host cannot be in a placement group.',
    );
  });

  it('should check only the choice itself for a template', () => {
    const template = { isLaunch: false };

    expect(hostError({ instanceType: 'm5.xlarge' }, template)).toBeUndefined();
    expect(hostError({ hostId: null }, template)).toBe('Select a Dedicated Host.');
  });

  it('should send the host with its tenancy only, and replace the placement as a whole', () => {
    const base = toLaunchSettings(hostDraft());
    const shared = toLaunchSettings(hostDraft({ tenancy: 'default' }));

    expect(base).toMatchObject({ tenancy: 'host', hostId: HOST_ID });
    expect(shared).not.toHaveProperty('hostId');
    expect(settingsOverrides(shared, base)).toEqual({ tenancy: 'default' });
    expect(settingsOverrides({ ...base, hostId: 'h-0b' }, base)).toEqual({
      tenancy: 'host',
      hostId: 'h-0b',
    });
  });
});
