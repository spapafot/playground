import { describe, expect, it } from 'vitest';

import {
  changedTunnelSettings,
  DEFAULT_TUNNEL,
  toTunnelDraft,
  toTunnelSettings,
  type TunnelDraft,
  validateTunnel,
  validateTunnels,
} from './tunnel-form';

const LOG_GROUP_ARN = 'arn:aws:logs:us-east-1:000000000000:log-group:/vpn/tunnels';

function draft(changes: Partial<TunnelDraft> = {}): TunnelDraft {
  return { ...DEFAULT_TUNNEL, ...changes };
}

describe('validateTunnel', () => {
  it('should accept the defaults of EC2', () => {
    expect(validateTunnel(DEFAULT_TUNNEL)).toEqual({});
  });

  it.each([
    ['another size', '169.254.10.0/29'],
    ['another range', '10.0.0.0/30'],
    ['host bits', '169.254.10.1/30'],
    ['a block AWS keeps', '169.254.169.252/30'],
  ])('should refuse an inside block with %s', (_label, insideCidr) => {
    expect(validateTunnel(draft({ insideCidr }))).toHaveProperty('insideCidr');
  });

  it('should check an inside IPv6 block by its own rules', () => {
    expect(validateTunnel(draft({ insideCidr: 'fd00:10::/126' }), 'ipv6')).toEqual({});
    expect(validateTunnel(draft({ insideCidr: '2001:db8::/126' }), 'ipv6')).toHaveProperty(
      'insideCidr',
    );
  });

  it.each(['short', '0starts_with_zero', 'has a space', 'a'.repeat(65)])(
    'should refuse the pre-shared key "%s"',
    (preSharedKey) => {
      expect(validateTunnel(draft({ preSharedKey }))).toHaveProperty('preSharedKey');
    },
  );

  it('should compare the values that limit each other', () => {
    expect(
      validateTunnel(draft({ phase1LifetimeSeconds: '900', phase2LifetimeSeconds: '900' })),
    ).toMatchObject({ phase2LifetimeSeconds: 'Enter less than the phase 1 lifetime.' });
    expect(
      validateTunnel(draft({ phase2LifetimeSeconds: '900', rekeyMarginTimeSeconds: '451' })),
    ).toEqual({ rekeyMarginTimeSeconds: 'Enter up to half of the phase 2 lifetime.' });
  });

  it('should ask for a value in each list', () => {
    expect(validateTunnel(draft({ ikeVersions: [] }))).toEqual({
      ikeVersions: 'Select at least one value.',
    });
  });
});

describe('validateTunnel for the logs', () => {
  it('should ask for a log group only when the log is enabled', () => {
    const log = { logGroupArn: null, outputFormat: 'json' };
    expect(
      validateTunnel(
        draft({ activityLog: { ...log, isEnabled: true }, bgpLog: { ...log, isEnabled: false } }),
      ),
    ).toEqual({ activityLog: 'Select a log group.' });
  });
});

describe('validateTunnels', () => {
  it('should refuse the same inside block for both tunnels', () => {
    const tunnel = draft({ insideCidr: '169.254.10.0/30' });
    const [first, second] = validateTunnels([tunnel, tunnel]);
    expect(first).toEqual({});
    expect(second).toHaveProperty('insideCidr');
  });
});

describe('toTunnelSettings', () => {
  it('should leave an empty block and key to EC2', () => {
    const settings = toTunnelSettings(DEFAULT_TUNNEL);
    expect(settings.insideCidr).toBeUndefined();
    expect(settings.preSharedKey).toBeUndefined();
    expect(settings.phase1DhGroupNumbers).toContain(14);
  });

  it('should give back the settings a draft was made from', () => {
    const settings = toTunnelSettings(
      draft({
        insideCidr: '169.254.10.0/30',
        preSharedKey: 'example_key_1',
        ikeVersions: ['ikev2'],
        bgpLog: { isEnabled: true, logGroupArn: LOG_GROUP_ARN, outputFormat: 'text' },
      }),
    );
    expect(toTunnelSettings(toTunnelDraft(settings))).toEqual(settings);
  });

  it('should turn a log off and drop its log group when it is not enabled', () => {
    const settings = toTunnelSettings(
      draft({
        activityLog: { isEnabled: false, logGroupArn: LOG_GROUP_ARN, outputFormat: 'json' },
      }),
    );
    expect(settings.activityLog).toBeNull();
  });

  it('should match a saved log group that ends in ":*" with the picker', () => {
    const { activityLog } = toTunnelDraft({
      activityLog: { logGroupArn: `${LOG_GROUP_ARN}:*`, outputFormat: 'json' },
    });
    expect(activityLog.logGroupArn).toBe(LOG_GROUP_ARN);
  });
});

describe('changedTunnelSettings', () => {
  it('should hold nothing when nothing changed', () => {
    expect(changedTunnelSettings(draft(), draft())).toEqual({});
  });

  it('should hold the changed options only, a log that goes off as null', () => {
    const saved = draft({
      insideCidr: '169.254.10.0/30',
      bgpLog: { isEnabled: true, logGroupArn: LOG_GROUP_ARN, outputFormat: 'json' },
    });

    const changed = changedTunnelSettings(saved, {
      ...saved,
      ikeVersions: ['ikev2'],
      bgpLog: { ...saved.bgpLog, isEnabled: false },
    });

    expect(changed).toEqual({ ikeVersions: ['ikev2'], bgpLog: null });
  });

  it('should hold only the setting of a log that changed, and a log that goes on whole', () => {
    const log = { isEnabled: true, logGroupArn: LOG_GROUP_ARN, outputFormat: 'json' };
    const saved = draft({ bgpLog: log });

    const changed = changedTunnelSettings(saved, {
      ...saved,
      activityLog: log,
      bgpLog: { ...log, outputFormat: 'text' },
    });

    expect(changed).toEqual({
      activityLog: { logGroupArn: LOG_GROUP_ARN, outputFormat: 'json' },
      bgpLog: { outputFormat: 'text' },
    });
  });

  it('should keep the saved block and key when their fields are emptied', () => {
    const saved = draft({ insideCidr: '169.254.10.0/30', preSharedKey: 'example_key_1' });

    const settings = changedTunnelSettings(saved, { ...saved, insideCidr: '', preSharedKey: '' });

    expect(Object.values(settings).every((value) => value === undefined)).toBe(true);
  });
});
