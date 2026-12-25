import type { Rule } from '@aws-sdk/client-wafv2';
import { describe, expect, it } from 'vitest';
import { editFirewallRules, parseFirewallRules, splitAddresses } from './firewall-rules.js';

const IPV4_SET = 'arn:aws:wafv2:us-east-1:000000000000:global/ipset/amplify-d1-ipv4/1';
const IPV6_SET = 'arn:aws:wafv2:us-east-1:000000000000:global/ipset/amplify-d1-ipv6/2';

describe('splitAddresses', () => {
  it('should separate IPv4 and IPv6 ranges', () => {
    expect(splitAddresses(['192.0.2.0/24', '2001:db8::/32', '198.51.100.7/32'])).toEqual({
      ipv4: ['192.0.2.0/24', '198.51.100.7/32'],
      ipv6: ['2001:db8::/32'],
    });
  });
});

describe('editFirewallRules', () => {
  it('should build every switch as a rule with priorities in form order', () => {
    // Act
    const rules = editFirewallRules(
      [],
      {
        amplifyRecommended: true,
        restrictDefaultDomain: true,
        ipProtection: { action: 'ALLOW', addresses: ['192.0.2.0/24', '2001:db8::/32'] },
        countryProtection: { action: 'BLOCK', countryCodes: ['KP'] },
      },
      [IPV4_SET, IPV6_SET],
    );

    // Assert
    expect(rules.map((rule) => [rule.Name, rule.Priority])).toEqual([
      ['AWS-AWSManagedRulesAmazonIpReputationList', 0],
      ['AWS-AWSManagedRulesCommonRuleSet', 1],
      ['AWS-AWSManagedRulesKnownBadInputsRuleSet', 2],
      ['RestrictAmplifyAppDomain', 3],
      ['IpAddressProtection', 4],
      ['CountryProtection', 5],
    ]);
    expect(rules[0]?.OverrideAction).toEqual({ None: {} });
    expect(rules[4]?.Action).toEqual({ Block: {} });
    expect(rules[4]?.Statement).toEqual({
      NotStatement: {
        Statement: {
          OrStatement: {
            Statements: [
              { IPSetReferenceStatement: { ARN: IPV4_SET } },
              { IPSetReferenceStatement: { ARN: IPV6_SET } },
            ],
          },
        },
      },
    });
    expect(rules[5]?.Statement).toEqual({ GeoMatchStatement: { CountryCodes: ['KP'] } });
  });

  it('should reference a single IP set directly and wrap an allowed country list', () => {
    const rules = editFirewallRules(
      [],
      {
        amplifyRecommended: false,
        restrictDefaultDomain: false,
        ipProtection: { action: 'BLOCK', addresses: ['192.0.2.0/24'] },
        countryProtection: { action: 'ALLOW', countryCodes: ['US', 'CA'] },
      },
      [IPV4_SET],
    );

    expect(rules.map((rule) => rule.Statement)).toEqual([
      { IPSetReferenceStatement: { ARN: IPV4_SET } },
      { NotStatement: { Statement: { GeoMatchStatement: { CountryCodes: ['US', 'CA'] } } } },
    ]);
  });

  it('should build no rule when every switch is off', () => {
    const rules = editFirewallRules(
      [],
      {
        amplifyRecommended: false,
        restrictDefaultDomain: false,
        ipProtection: null,
        countryProtection: null,
      },
      [],
    );

    expect(rules).toEqual([]);
  });
});

describe('parseFirewallRules', () => {
  it('should read back the switches of rules it built', () => {
    // Arrange
    const rules = editFirewallRules(
      [],
      {
        amplifyRecommended: true,
        restrictDefaultDomain: true,
        ipProtection: { action: 'ALLOW', addresses: ['192.0.2.0/24'] },
        countryProtection: { action: 'ALLOW', countryCodes: ['US'] },
      },
      [IPV4_SET, IPV6_SET],
    );

    // Act
    const parsed = parseFirewallRules(rules);

    // Assert
    expect(parsed).toEqual({
      amplifyRecommended: true,
      restrictDefaultDomain: true,
      ipProtection: { action: 'ALLOW', ipSetArns: [IPV4_SET, IPV6_SET] },
      countryProtection: { action: 'ALLOW', countryCodes: ['US'] },
    });
  });

  it('should read a web ACL made elsewhere by what its rules do', () => {
    // Arrange: only two of the three recommended groups, and a host match on another header
    const rules: Rule[] = [
      {
        Name: 'core',
        Priority: 0,
        Statement: {
          ManagedRuleGroupStatement: { VendorName: 'AWS', Name: 'AWSManagedRulesCommonRuleSet' },
        },
        OverrideAction: { None: {} },
        VisibilityConfig: undefined,
      },
      {
        Name: 'bad-inputs',
        Priority: 1,
        Statement: {
          ManagedRuleGroupStatement: {
            VendorName: 'AWS',
            Name: 'AWSManagedRulesKnownBadInputsRuleSet',
          },
        },
        OverrideAction: { None: {} },
        VisibilityConfig: undefined,
      },
      {
        Name: 'referer',
        Priority: 2,
        Action: { Block: {} },
        Statement: {
          ByteMatchStatement: {
            SearchString: new TextEncoder().encode('amplifyapp.com'),
            FieldToMatch: { SingleHeader: { Name: 'referer' } },
            TextTransformations: [],
            PositionalConstraint: 'ENDS_WITH',
          },
        },
        VisibilityConfig: undefined,
      },
    ];

    // Act
    const parsed = parseFirewallRules(rules);

    // Assert
    expect(parsed).toEqual({
      amplifyRecommended: false,
      restrictDefaultDomain: false,
      ipProtection: null,
      countryProtection: null,
    });
  });

  it.each([{ Allow: {} }, { Count: {} }])(
    'should not take a rule with the action %j for a protection',
    (action) => {
      // Arrange: a rule that somebody added, which lets the requests from Germany through
      const foreignRule: Rule = {
        Name: 'germany',
        Priority: 0,
        Action: action,
        Statement: { GeoMatchStatement: { CountryCodes: ['DE'] } },
        VisibilityConfig: undefined,
      };

      // Act
      const parsed = parseFirewallRules([foreignRule]);
      const protectedRules = editFirewallRules(
        [foreignRule],
        { countryProtection: { action: 'BLOCK', countryCodes: ['FR'] } },
        [],
      );
      const switchedOff = editFirewallRules([foreignRule], { countryProtection: null }, []);

      // Assert
      expect(parsed.countryProtection).toBeNull();
      expect(protectedRules).toEqual([
        foreignRule,
        expect.objectContaining({
          Name: 'CountryProtection',
          Action: { Block: {} },
          Statement: { GeoMatchStatement: { CountryCodes: ['FR'] } },
        }),
      ]);
      expect(switchedOff).toEqual([foreignRule]);
    },
  );

  it('should make its own rules block again when they were set to count', () => {
    // Arrange
    const settings = {
      amplifyRecommended: true,
      restrictDefaultDomain: true,
      ipProtection: null,
      countryProtection: { action: 'BLOCK' as const, countryCodes: ['KP'] },
    };
    const blocking = editFirewallRules([], settings, []);
    const counting = blocking.map((rule) =>
      rule.Action ? { ...rule, Action: { Count: {} } } : { ...rule, OverrideAction: { Count: {} } },
    );

    // Act
    const parsed = parseFirewallRules(counting);
    const edited = editFirewallRules(counting, settings, []);

    // Assert
    expect(parsed).toEqual({
      amplifyRecommended: false,
      restrictDefaultDomain: false,
      ipProtection: null,
      countryProtection: null,
    });
    expect(edited).toEqual(blocking);
  });
});
