import { describe, expect, it } from 'vitest';

import {
  formatPorts,
  newRuleDraft,
  toRuleDraft,
  toRules,
  toRuleSettings,
  validateRuleDraft,
} from './mirror-rules';

const HTTPS = {
  ...newRuleDraft([]),
  protocol: '6',
  destinationPorts: '443',
  description: ' web ',
};

describe('newRuleDraft', () => {
  it.each([
    [[], '100'],
    [[100, 210], '300'],
    [[32_700], ''],
  ])('should number a rule after %o', (taken, ruleNumber) => {
    expect(newRuleDraft(taken).ruleNumber).toBe(ruleNumber);
  });
});

describe('validateRuleDraft', () => {
  it('should accept a new rule', () => {
    expect(toRuleSettings(newRuleDraft([]), [])).toMatchObject({
      ruleNumber: 100,
      ruleAction: 'accept',
      protocol: null,
      sourceCidrBlock: '0.0.0.0/0',
    });
  });

  it.each([
    [{ ruleNumber: '0' }, 'ruleNumber', 'Enter a whole number from 1 to 32766.'],
    [{ ruleNumber: '200' }, 'ruleNumber', 'Another rule uses this number.'],
    [
      { protocol: 'custom', protocolNumber: '256' },
      'protocolNumber',
      'Enter a protocol number from 0 to 255.',
    ],
    [
      { sourcePorts: '90-80' },
      'sourcePorts',
      'Enter a port from 0 to 65535 or a range such as 1024-65535.',
    ],
    [
      { sourceCidr: '10.0.0.0' },
      'sourceCidr',
      'Enter an IPv4 or IPv6 CIDR block such as 10.0.0.0/16.',
    ],
    [
      { sourceCidr: '::/0' },
      'destinationCidr',
      'The source and the destination must both be IPv4 or both be IPv6.',
    ],
  ])('should refuse %o', (change, field, message) => {
    const draft = { ...HTTPS, ...change };

    expect(validateRuleDraft(draft, [200])).toMatchObject({ [field]: message });
    expect(toRuleSettings(draft, [200])).toBeNull();
  });

  it('should ignore the ports of a protocol without ports', () => {
    expect(toRuleSettings({ ...HTTPS, protocol: '1', destinationPorts: 'x' }, [])).toMatchObject({
      protocol: 1,
      destinationPortRange: null,
    });
  });
});

describe('toRules', () => {
  it('should send nothing while two rules have the same number', () => {
    expect(toRules([HTTPS, { ...HTTPS, key: 1 }])).toBeNull();
    expect(toRules([HTTPS, { ...HTTPS, key: 1, ruleNumber: '200' }])).toHaveLength(2);
  });
});

describe('toRuleDraft', () => {
  it('should give back the rule it was made from', () => {
    const settings = {
      ruleNumber: 10,
      ruleAction: 'reject' as const,
      protocol: 47,
      sourcePortRange: null,
      destinationPortRange: null,
      sourceCidrBlock: '::/0',
      destinationCidrBlock: '2001:db8::/32',
      description: 'gre',
    };
    const rule = { ruleId: 'tmfr-0a', ...settings };

    expect(toRuleDraft(rule)).toMatchObject({ protocol: 'custom', protocolNumber: '47' });
    expect(toRuleSettings(toRuleDraft(rule), [])).toEqual(settings);
  });
});

describe('formatPorts', () => {
  it('should show one port, a range and all ports', () => {
    expect([{ from: 80, to: 80 }, { from: 1024, to: 65_535 }, null].map(formatPorts)).toEqual([
      '80',
      '1024-65535',
      '-',
    ]);
  });
});
