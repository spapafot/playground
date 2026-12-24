import { describe, expect, it } from 'vitest';

import {
  draftPortRangeText,
  formatPortRange,
  formatProtocol,
  formatRuleSource,
  newRuleDraft,
  permissionEntriesLabel,
  ruleTypeOf,
  toRuleDraft,
  toRuleInput,
  validateRuleDraft,
} from './security-group-rules';
import { allTrafficFromDefault, createRule } from './security-group-test-data';

describe('security group rule model', () => {
  describe('ruleTypeOf', () => {
    it.each([
      [{ ipProtocol: 'tcp', fromPort: 22, toPort: 22 }, 'SSH'],
      [{ ipProtocol: 'udp', fromPort: 53, toPort: 53 }, 'DNS (UDP)'],
      [{ ipProtocol: 'tcp', fromPort: 53, toPort: 53 }, 'DNS (TCP)'],
      [{ ipProtocol: 'tcp', fromPort: 0, toPort: 65535 }, 'All TCP'],
      [{ ipProtocol: 'tcp', fromPort: 8000, toPort: 8100 }, 'Custom TCP'],
      [{ ipProtocol: '6', fromPort: 443, toPort: 443 }, 'HTTPS'],
      [{ ipProtocol: 'icmp', fromPort: -1, toPort: -1 }, 'All ICMP - IPv4'],
      [{ ipProtocol: 'icmp', fromPort: 8, toPort: -1 }, 'Custom ICMP - IPv4'],
      [{ ipProtocol: 'icmpv6', fromPort: -1, toPort: -1 }, 'All ICMP - IPv6'],
      [{ ipProtocol: '-1', fromPort: null, toPort: null }, 'All traffic'],
      [{ ipProtocol: '50', fromPort: null, toPort: null }, 'Custom protocol'],
    ])('should name %j as %s', (rule, label) => {
      // Act
      const type = ruleTypeOf(rule);

      // Assert
      expect(type.label).toBe(label);
    });
  });

  it('should format the protocol, port range and source columns as the console does', () => {
    // Arrange
    const rules = [
      createRule({ ipProtocol: 'tcp', fromPort: 8000, toPort: 8100 }),
      createRule({ ipProtocol: 'icmp', fromPort: 8, toPort: -1 }),
      allTrafficFromDefault,
    ];

    // Act
    const columns = rules.map((rule) => [
      formatProtocol(rule),
      formatPortRange(rule),
      formatRuleSource(rule),
    ]);

    // Assert
    expect(columns).toEqual([
      ['TCP', '8000 - 8100', '10.0.0.0/8'],
      ['Echo Request', 'N/A', '10.0.0.0/8'],
      ['All', 'All', 'sg-0000000000000000b / default'],
    ]);
  });

  it('should count permission entries in the singular and the plural', () => {
    // Act and assert
    expect(permissionEntriesLabel(1)).toBe('1 Permission entry');
    expect(permissionEntriesLabel(3)).toBe('3 Permission entries');
  });

  describe('toRuleInput', () => {
    it('should keep the rule ID and turn a group source into a referenced group', () => {
      // Arrange
      const draft = toRuleDraft(allTrafficFromDefault);

      // Act
      const input = toRuleInput(draft);

      // Assert
      expect(input).toEqual({
        ruleId: 'sgr-00000000000000002',
        ipProtocol: '-1',
        fromPort: null,
        toPort: null,
        referencedGroupId: 'sg-0000000000000000b',
        description: undefined,
      });
    });

    it('should send a typed port range and an IPv6 source of a new custom rule', () => {
      // Arrange
      const draft = {
        ...newRuleDraft(),
        portRange: '8000 - 8100',
        source: '::/0',
        description: ' app ',
      };

      // Act
      const input = toRuleInput(draft);

      // Assert
      expect(input).toEqual({
        ruleId: undefined,
        ipProtocol: 'tcp',
        fromPort: 8000,
        toPort: 8100,
        cidrIpv6: '::/0',
        description: 'app',
      });
    });

    it('should keep what the row of an existing rule does not show until it is changed', () => {
      // Arrange
      const icmp = createRule({ ipProtocol: 'icmp', fromPort: 3, toPort: 4 });
      const esp = createRule({ ipProtocol: '50', fromPort: -1, toPort: -1 });
      const draft = toRuleDraft(icmp);

      // Act and assert
      expect(toRuleInput({ ...draft, description: 'PMTU' })).toMatchObject({
        ipProtocol: 'icmp',
        fromPort: 3,
        toPort: 4,
      });
      expect(toRuleInput({ ...draft, icmpType: 0 })).toMatchObject({ fromPort: 0, toPort: -1 });
      expect(toRuleInput(toRuleDraft(esp))).toMatchObject({ fromPort: -1, toPort: -1 });
    });

    it('should keep the spaces around an untouched description and trim a new one', () => {
      // Arrange
      const draft = toRuleDraft(createRule({ description: ' office ' }));

      // Act
      const untouched = toRuleInput(draft);
      const edited = toRuleInput({ ...draft, description: ' home ' });

      // Assert
      expect(untouched.description).toBe(' office ');
      expect(edited.description).toBe('home');
    });

    it('should show the code of an ICMP rule that has one', () => {
      // Arrange
      const rule = createRule({ ipProtocol: 'icmp', fromPort: 3, toPort: 4 });

      // Act and assert
      expect(formatPortRange(rule)).toBe('Code 4');
      expect(draftPortRangeText(toRuleDraft(rule))).toBe('Code 4');
      expect(draftPortRangeText({ ...toRuleDraft(rule), icmpType: 8 })).toBe('N/A');
    });

    it('should send the ICMP type with all codes and fixed ports for named types', () => {
      // Arrange
      const icmp = { ...newRuleDraft(), typeId: 'custom-icmp', icmpType: 0, source: '10.0.0.0/8' };
      const ssh = { ...newRuleDraft(), typeId: 'ssh', source: 'pl-63a5400a' };

      // Act
      const inputs = [toRuleInput(icmp), toRuleInput(ssh)];

      // Assert
      expect(inputs).toEqual([
        expect.objectContaining({ ipProtocol: 'icmp', fromPort: 0, toPort: -1 }),
        expect.objectContaining({
          ipProtocol: 'tcp',
          fromPort: 22,
          toPort: 22,
          prefixListId: 'pl-63a5400a',
        }),
      ]);
    });
  });

  describe('validateRuleDraft', () => {
    it('should ask for a port range and a source of a new custom TCP rule', () => {
      // Act
      const errors = validateRuleDraft(newRuleDraft(), 'inbound');

      // Assert
      expect(errors).toEqual({ portRange: 'Enter a port range.', source: 'Enter a source.' });
    });

    it.each([
      ['70000', 'Enter a valid port range from 0 to 65535, such as 22 or 8000-8100.'],
      ['90-80', 'Enter a valid port range from 0 to 65535, such as 22 or 8000-8100.'],
    ])('should refuse the port range %s', (portRange, message) => {
      // Arrange
      const draft = { ...newRuleDraft(), portRange, source: '10.0.0.0/8' };

      // Act
      const errors = validateRuleDraft(draft, 'outbound');

      // Assert
      expect(errors).toEqual({ portRange: message });
    });

    it.each([
      '10.0.0.0',
      '10.0.0.0/33',
      '300.0.0.0/8',
      '010.0.0.0/8',
      'my-group',
      ':::::/64',
      '1::2::3/64',
      '2001:db8:1:2:3:4:5:6:7/64',
      '2001:db8::/129',
    ])('should refuse the source %s', (source) => {
      // Arrange
      const draft = { ...newRuleDraft(), typeId: 'https', source };

      // Act
      const errors = validateRuleDraft(draft, 'inbound');

      // Assert
      expect(errors.source).toBe('Enter a valid CIDR block, security group ID or prefix list ID.');
    });

    it.each(['10.50.0.7/16', '0.0.0.0/0', '2001:DB8::1/64', '::ffff:1.2.3.4/128', '::/0'])(
      'should accept the source %s',
      (source) => {
        expect(
          validateRuleDraft({ ...newRuleDraft(), typeId: 'https', source }, 'inbound'),
        ).toEqual({});
      },
    );

    it.each([
      ['1', 'Choose the type Custom ICMP - IPv4 for protocol 1.'],
      ['6', 'Choose the type Custom TCP for protocol 6.'],
      ['17', 'Choose the type Custom UDP for protocol 17.'],
      ['50', undefined],
    ])('should send protocol %s to the type that has its ports', (protocolNumber, message) => {
      // Arrange
      const draft = {
        ...newRuleDraft(),
        typeId: 'custom-protocol',
        protocolNumber,
        source: '10.0.0.0/8',
      };

      // Act
      const errors = validateRuleDraft(draft, 'inbound');

      // Assert
      expect(errors.protocolNumber).toBe(message);
    });

    it.each(["Bob's office", 'say "hi"', 'γραφείο', 'a<b'])(
      'should refuse the description %s',
      (description) => {
        // Arrange
        const draft = { ...newRuleDraft(), typeId: 'https', source: '10.0.0.0/8', description };

        // Act
        const errors = validateRuleDraft(draft, 'inbound');

        // Assert
        expect(errors).toEqual({
          description:
            'Descriptions can include only a-z, A-Z, 0-9, spaces and ._-:/()#,@[]+=&;{}!$*.',
        });
      },
    );

    it('should refuse a custom protocol number above 255', () => {
      // Arrange
      const draft = {
        ...newRuleDraft(),
        typeId: 'custom-protocol',
        protocolNumber: '256',
        source: '10.0.0.0/8',
      };

      // Act
      const errors = validateRuleDraft(draft, 'inbound');

      // Assert
      expect(errors).toEqual({ protocolNumber: 'Enter a protocol number from 0 to 255.' });
    });
  });
});
