import { describe, expect, it } from 'vitest';

import {
  formatRuleNumber,
  formatRulePorts,
  formatRuleProtocol,
  formatRuleType,
  isDraftValid,
  type NetworkAclRuleDraft,
  newDraft,
  toDrafts,
  toRule,
  validateDraft,
} from './network-acl-rules';
import type { NetworkAclRule } from './network-acls-api';

function rule(overrides: Partial<NetworkAclRule> = {}): NetworkAclRule {
  return {
    ruleNumber: 100,
    protocol: '6',
    action: 'allow',
    cidrBlock: '0.0.0.0/0',
    ipv6CidrBlock: null,
    portRange: { from: 80, to: 80 },
    icmp: null,
    ...overrides,
  };
}

function draft(overrides: Partial<NetworkAclRuleDraft> = {}): NetworkAclRuleDraft {
  return {
    key: 0,
    ruleNumber: '100',
    typeId: 'custom-tcp',
    protocol: '',
    ports: '8080',
    cidr: '10.0.0.0/16',
    action: 'allow',
    ...overrides,
  };
}

const FINAL_RULE = rule({ ruleNumber: 32_767, protocol: '-1', action: 'deny', portRange: null });

describe('formatting a rule', () => {
  it.each([
    [rule(), 'HTTP (80)', 'TCP (6)', '80'],
    [rule({ portRange: { from: 1024, to: 65_535 } }), 'Custom TCP', 'TCP (6)', '1024 - 65535'],
    [rule({ protocol: '17', portRange: { from: 53, to: 53 } }), 'DNS (UDP) (53)', 'UDP (17)', '53'],
    [
      rule({ protocol: '1', portRange: null, icmp: { type: 8, code: 0 } }),
      'Custom ICMP - IPv4',
      'ICMP (1)',
      '8 / 0',
    ],
    [
      rule({ protocol: '58', portRange: null, icmp: { type: -1, code: -1 } }),
      'Custom ICMP - IPv6',
      'IPv6 ICMP (58)',
      'All',
    ],
    [rule({ protocol: '47', portRange: null }), 'Custom Protocol', '47', 'All'],
    [FINAL_RULE, 'All traffic', 'All', 'All'],
  ])('should name the type, protocol and ports of rule %#', (input, type, protocol, ports) => {
    // Act and assert
    expect(formatRuleType(input)).toBe(type);
    expect(formatRuleProtocol(input.protocol)).toBe(protocol);
    expect(formatRulePorts(input)).toBe(ports);
  });

  it('should show the final deny rule as "*"', () => {
    // Act and assert
    expect(formatRuleNumber(FINAL_RULE)).toBe('*');
    expect(formatRuleNumber(rule())).toBe('100');
  });
});

describe('editing rules', () => {
  it('should turn every kind of rule into a row and back without a change', () => {
    // Arrange
    const rules = [
      rule(),
      rule({ ruleNumber: 110, portRange: { from: 1, to: 2 }, action: 'deny' }),
      rule({ ruleNumber: 120, protocol: '1', portRange: null, icmp: { type: 8, code: -1 } }),
      rule({ ruleNumber: 130, protocol: '47', portRange: null }),
      rule({ ruleNumber: 140, cidrBlock: null, ipv6CidrBlock: '::/0' }),
      rule({ ruleNumber: 150, protocol: '-1', portRange: null }),
    ];

    // Act
    const drafts = toDrafts([...rules, FINAL_RULE]);

    // Assert
    expect(drafts.every((row) => isDraftValid(validateDraft(row, drafts)))).toBe(true);
    expect(drafts.map(toRule)).toEqual(rules);
  });

  it('should number a new rule after the highest one', () => {
    // Act and assert
    expect(newDraft([]).ruleNumber).toBe('100');
    expect(newDraft([draft({ ruleNumber: '210' })]).ruleNumber).toBe('300');
    expect(newDraft([draft({ ruleNumber: '32766' })]).ruleNumber).toBe('');
  });

  it.each([
    [{ ruleNumber: '' }, 'ruleNumber', /1 to 32766/],
    [{ ruleNumber: '32767' }, 'ruleNumber', /1 to 32766/],
    [{ ruleNumber: '1.5' }, 'ruleNumber', /1 to 32766/],
    [{ ports: '' }, 'ports', /a port from 0 to 65535/],
    [{ ports: '90-80' }, 'ports', /a port from 0 to 65535/],
    [{ ports: '65536' }, 'ports', /a port from 0 to 65535/],
    [{ typeId: 'custom-icmp', ports: '8' }, 'ports', /ICMP type and code/],
    [{ typeId: 'custom-protocol', protocol: '256' }, 'protocol', /0 to 255/],
    [{ typeId: 'custom-protocol', protocol: '6' }, 'protocol', /Choose the type Custom TCP/],
    [{ cidr: '10.0.0.0' }, 'cidr', /CIDR block/],
  ] as const)('should explain what is wrong with %o', (overrides, field, message) => {
    // Arrange
    const row = draft(overrides);

    // Act
    const errors = validateDraft(row, [row]);

    // Assert
    expect(errors[field]).toMatch(message);
    expect(Object.values(errors).filter(Boolean)).toHaveLength(1);
  });

  it('should refuse a number that another rule uses', () => {
    // Arrange
    const rows = [draft(), draft({ key: 1 })];

    // Act and assert
    expect(validateDraft(rows[1]!, rows).ruleNumber).toBe('Another rule uses this number.');
  });
});
