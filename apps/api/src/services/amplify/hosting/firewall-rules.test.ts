import type { ManagedRuleGroupStatement, Rule, Statement } from '@aws-sdk/client-wafv2';
import { describe, expect, it } from 'vitest';
import {
  editFirewallRules,
  FIREWALL_SWITCHES,
  parseFirewallRules,
  ruleFingerprint,
  splitAddresses,
  switchOfRule,
  type FirewallSettings,
  type FirewallSwitch,
  type ParsedFirewallRules,
} from './firewall-rules.js';

const IPV4_SET = 'arn:aws:wafv2:us-east-1:000000000000:global/ipset/amplify-d1-ipv4/1';
const IPV6_SET = 'arn:aws:wafv2:us-east-1:000000000000:global/ipset/amplify-d1-ipv6/2';

const ALL_ON: FirewallSettings = {
  amplifyRecommended: true,
  restrictDefaultDomain: true,
  ipProtection: { action: 'BLOCK', addresses: ['192.0.2.0/24'] },
  countryProtection: { action: 'BLOCK', countryCodes: ['KP'] },
};
const ALL_OFF: FirewallSettings = {
  amplifyRecommended: false,
  restrictDefaultDomain: false,
  ipProtection: null,
  countryProtection: null,
};
const ALL_READ_OFF: ParsedFirewallRules = { ...ALL_OFF, ipProtection: null };

const FOREIGN_SET = 'arn:aws:wafv2:us-east-1:000000000000:global/ipset/office/3';
const isOwnIpSet = (arn: string) => arn === IPV4_SET || arn === IPV6_SET;

function editRules(
  current: Rule[],
  changes: Partial<FirewallSettings>,
  ipSetArns: string[],
): Rule[] {
  return editFirewallRules(current, changes, ipSetArns, isOwnIpSet);
}

function parseRules(rules: Rule[]): ParsedFirewallRules {
  return parseFirewallRules(rules, isOwnIpSet);
}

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
    const rules = editRules(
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
    const rules = editRules(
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
    const rules = editRules([], ALL_OFF, []);

    expect(rules).toEqual([]);
  });
});

describe('parseFirewallRules', () => {
  it('should read back the switches of rules it built', () => {
    // Arrange
    const rules = editRules(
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
    const parsed = parseRules(rules);

    // Assert
    expect(parsed).toEqual({
      amplifyRecommended: true,
      restrictDefaultDomain: true,
      ipProtection: { action: 'ALLOW', ipSetArns: [IPV4_SET, IPV6_SET] },
      countryProtection: { action: 'ALLOW', countryCodes: ['US'] },
    });
  });

  it('should not take Block rules with other names for a switch', () => {
    // Arrange: rules that somebody added, with the statements that Playground writes itself
    const foreignRules = editRules([], ALL_ON, [IPV4_SET]).map((rule, index) => ({
      ...rule,
      Name: `foreign-${index}`,
    }));

    // Act
    const parsed = parseRules(foreignRules);

    // Assert
    expect(parsed).toEqual(ALL_READ_OFF);
  });
});

/** The rules that somebody else can add for the same requests as a switch. */
const FOREIGN_RULES: Record<
  FirewallSwitch,
  Pick<Rule, 'Action' | 'OverrideAction' | 'Statement'>[]
> = {
  amplifyRecommended: [
    { OverrideAction: { None: {} }, Statement: groupStatement() },
    { OverrideAction: { Count: {} }, Statement: groupStatement() },
    {
      OverrideAction: { None: {} },
      Statement: groupStatement({
        ScopeDownStatement: { GeoMatchStatement: { CountryCodes: ['DE'] } },
      }),
    },
  ],
  restrictDefaultDomain: withEachAction({
    ByteMatchStatement: {
      SearchString: new TextEncoder().encode('amplifyapp.com'),
      FieldToMatch: { SingleHeader: { Name: 'host' } },
      TextTransformations: [{ Priority: 0, Type: 'LOWERCASE' }],
      PositionalConstraint: 'ENDS_WITH',
    },
  }),
  ipProtection: withEachAction({ IPSetReferenceStatement: { ARN: IPV4_SET } }),
  countryProtection: withEachAction({ GeoMatchStatement: { CountryCodes: ['DE'] } }),
};

function groupStatement(settings: Partial<ManagedRuleGroupStatement> = {}): Statement {
  return {
    ManagedRuleGroupStatement: {
      VendorName: 'AWS',
      Name: 'AWSManagedRulesCommonRuleSet',
      ...settings,
    },
  };
}

function withEachAction(statement: Statement) {
  return [{ Block: {} }, { Count: {} }, { Allow: {} }].map((action) => ({
    Action: action,
    Statement: statement,
  }));
}

const FOREIGN_CASES = FIREWALL_SWITCHES.flatMap((name) =>
  FOREIGN_RULES[name].flatMap((content) =>
    (['before', 'after'] as const).map((position) => ({
      name,
      position,
      content,
      label: JSON.stringify(content.Action ?? content.OverrideAction),
    })),
  ),
);

describe('a rule that somebody else added', () => {
  function without(settings: FirewallSettings, name: FirewallSwitch): FirewallSettings {
    return { ...settings, [name]: ALL_OFF[name] };
  }

  describe.each(FOREIGN_CASES)('for $name with $label, $position ours', (testCase) => {
    const { name, position, content } = testCase;
    const foreign: Rule = {
      Name: 'foreign',
      Priority: position === 'before' ? 0 : 90,
      ...content,
      VisibilityConfig: undefined,
    };
    /** Playground's rules for the settings, with the foreign one at its place. */
    function stored(settings: FirewallSettings): Rule[] {
      const own = editRules([], settings, [IPV4_SET]).map((rule) => ({
        ...rule,
        Priority: (rule.Priority ?? 0) + 10,
      }));
      return position === 'before' ? [foreign, ...own] : [...own, foreign];
    }

    it('should leave the switch off and stay when the switch is turned on', () => {
      // Arrange
      const rules = stored(ALL_OFF);

      // Act
      const parsed = parseRules(rules);
      const edited = editRules(rules, { [name]: ALL_ON[name] }, [IPV4_SET]);

      // Assert
      expect(parsed).toEqual(ALL_READ_OFF);
      const own = editRules([], { [name]: ALL_ON[name] }, [IPV4_SET]);
      const firstPriority = (foreign.Priority ?? 0) + 1;
      expect(edited).toEqual([
        foreign,
        ...own.map((rule, index) => ({ ...rule, Priority: firstPriority + index })),
      ]);
    });

    it('should stay when the switch is turned off', () => {
      // Act
      const edited = editRules(stored(ALL_ON), { [name]: ALL_OFF[name] }, []);

      // Assert
      const left = stored(ALL_ON).filter((rule) => switchOfRule(rule) !== name);
      expect(edited).toEqual(left);
      expect(edited).toContainEqual(foreign);
      expect(parseRules(edited)).toEqual({
        ...parseRules(stored(ALL_ON)),
        [name]: ALL_READ_OFF[name],
      });
    });

    it('should stay when another switch is saved', () => {
      // Arrange
      const other = name === 'countryProtection' ? 'restrictDefaultDomain' : 'countryProtection';
      const rules = stored(without(ALL_ON, other));

      // Act
      const edited = editRules(rules, { [other]: ALL_ON[other] }, []);

      // Assert
      expect(edited.slice(0, -1)).toEqual(rules);
      expect(switchOfRule(edited.at(-1) ?? foreign)).toBe(other);
    });
  });
});

describe("a rule with Playground's name that somebody changed in AWS WAF", () => {
  const COUNTRY_RULE: Rule = {
    Name: 'CountryProtection',
    Priority: 4,
    Action: { Block: {} },
    Statement: { GeoMatchStatement: { CountryCodes: ['DE'] } },
    VisibilityConfig: undefined,
  };
  const GROUP_RULE: Rule = {
    Name: 'AWS-AWSManagedRulesCommonRuleSet',
    Priority: 4,
    OverrideAction: { None: {} },
    Statement: groupStatement(),
    VisibilityConfig: undefined,
  };
  const CHANGED: { change: string; name: FirewallSwitch; rule: Rule }[] = [
    {
      change: 'to Count',
      name: 'countryProtection',
      rule: { ...COUNTRY_RULE, Action: { Count: {} } },
    },
    {
      change: 'to Allow',
      name: 'countryProtection',
      rule: { ...COUNTRY_RULE, Action: { Allow: {} } },
    },
    {
      change: 'to a second condition',
      name: 'countryProtection',
      rule: {
        ...COUNTRY_RULE,
        Statement: {
          AndStatement: {
            Statements: [
              { GeoMatchStatement: { CountryCodes: ['DE'] } },
              { LabelMatchStatement: { Scope: 'LABEL', Key: 'test' } },
            ],
          },
        },
      },
    },
    {
      change: 'to a forwarded address',
      name: 'countryProtection',
      rule: {
        ...COUNTRY_RULE,
        Statement: {
          GeoMatchStatement: {
            CountryCodes: ['DE'],
            ForwardedIPConfig: { HeaderName: 'X-Forwarded-For', FallbackBehavior: 'MATCH' },
          },
        },
      },
    },
    {
      change: 'to another host',
      name: 'restrictDefaultDomain',
      rule: {
        Name: 'RestrictAmplifyAppDomain',
        Priority: 4,
        Action: { Block: {} },
        Statement: {
          ByteMatchStatement: {
            SearchString: new TextEncoder().encode('dev.d1.amplifyapp.com'),
            FieldToMatch: { SingleHeader: { Name: 'host' } },
            TextTransformations: [{ Priority: 0, Type: 'LOWERCASE' }],
            PositionalConstraint: 'EXACTLY',
          },
        },
        VisibilityConfig: undefined,
      },
    },
    {
      change: 'to an IP set with a country',
      name: 'ipProtection',
      rule: {
        Name: 'IpAddressProtection',
        Priority: 4,
        Action: { Block: {} },
        Statement: {
          OrStatement: {
            Statements: [
              { IPSetReferenceStatement: { ARN: IPV4_SET } },
              { GeoMatchStatement: { CountryCodes: ['DE'] } },
            ],
          },
        },
        VisibilityConfig: undefined,
      },
    },
    {
      change: 'to Count',
      name: 'amplifyRecommended',
      rule: { ...GROUP_RULE, OverrideAction: { Count: {} } },
    },
    {
      change: 'to a part of the requests',
      name: 'amplifyRecommended',
      rule: {
        ...GROUP_RULE,
        Statement: groupStatement({
          ScopeDownStatement: { GeoMatchStatement: { CountryCodes: ['DE'] } },
        }),
      },
    },
    {
      change: 'to count one of its rules',
      name: 'amplifyRecommended',
      rule: {
        ...GROUP_RULE,
        Statement: groupStatement({
          RuleActionOverrides: [{ Name: 'NoUserAgent_HEADER', ActionToUse: { Count: {} } }],
        }),
      },
    },
  ];

  /** The web ACL with every switch on, in which somebody changed one rule. */
  function withChanged(rule: Rule): Rule[] {
    return editRules([], ALL_ON, [IPV4_SET]).map((own) =>
      own.Name === rule.Name ? { ...rule, Priority: own.Priority } : own,
    );
  }

  describe.each(CHANGED)('$name $change', ({ name, rule }) => {
    it('should read as not enabled', () => {
      expect(parseRules(withChanged(rule))).toEqual({
        ...parseRules(editRules([], ALL_ON, [IPV4_SET])),
        [name]: ALL_READ_OFF[name],
      });
    });

    it('should be replaced in its place when its switch is turned on', () => {
      const edited = editRules(withChanged(rule), { [name]: ALL_ON[name] }, [IPV4_SET]);

      expect(edited).toEqual(editRules([], ALL_ON, [IPV4_SET]));
    });

    it('should stay when another switch is saved or its own is off', () => {
      // Arrange
      const rules = withChanged(rule);
      const other = name === 'countryProtection' ? 'restrictDefaultDomain' : 'countryProtection';

      // Act
      const otherOff = editRules(rules, { [other]: ALL_OFF[other] }, []);
      const ownOff = editRules(rules, { [name]: ALL_OFF[name] }, []);

      // Assert
      expect(otherOff).toEqual(rules.filter((stored) => switchOfRule(stored) !== other));
      const changedRule = rules.find((stored) => stored.Name === rule.Name);
      expect(ownOff).toEqual(
        rules.filter((stored) => switchOfRule(stored) !== name || stored === changedRule),
      );
    });
  });

  it('should still be ours when only its response was changed', () => {
    // Arrange
    const response = { Block: { CustomResponse: { ResponseCode: 404 } } };

    // Act
    const edited = editRules(
      [{ ...COUNTRY_RULE, Action: response }],
      { countryProtection: { action: 'ALLOW', countryCodes: ['FR'] } },
      [],
    );

    // Assert
    expect(edited).toEqual([
      {
        ...COUNTRY_RULE,
        Action: response,
        Statement: { NotStatement: { Statement: { GeoMatchStatement: { CountryCodes: ['FR'] } } } },
      },
    ]);
  });
});

describe('ruleFingerprint', () => {
  const rule: Rule = {
    Name: 'CountryProtection',
    Priority: 4,
    Action: { Block: {} },
    Statement: { GeoMatchStatement: { CountryCodes: ['DE', 'FR'] } },
    VisibilityConfig: undefined,
  };

  it('should stay the same for another priority and another order of the countries', () => {
    const moved: Rule = {
      ...rule,
      Priority: 9,
      Statement: { GeoMatchStatement: { CountryCodes: ['FR', 'DE'] } },
    };

    expect(ruleFingerprint(moved)).toBe(ruleFingerprint(rule));
  });

  it('should change with the action and with the statement', () => {
    const counting: Rule = { ...rule, Action: { Count: {} } };
    const shorter: Rule = { ...rule, Statement: { GeoMatchStatement: { CountryCodes: ['DE'] } } };

    expect(ruleFingerprint(counting)).not.toBe(ruleFingerprint(rule));
    expect(ruleFingerprint(shorter)).not.toBe(ruleFingerprint(rule));
  });
});

describe('an IP protection rule that points to the IP set of somebody else', () => {
  const pointingTo = (...arns: string[]): Rule[] =>
    editRules([], { ipProtection: ALL_ON.ipProtection }, arns);

  it.each([
    ['only that IP set', pointingTo(FOREIGN_SET)],
    ["that IP set next to Playground's", pointingTo(IPV4_SET, FOREIGN_SET)],
  ])('should not stand for the switch with %s', (_content, rules) => {
    expect(parseRules(rules).ipProtection).toBeNull();
  });

  it('should stay when the switch is turned off and be replaced when it is turned on', () => {
    const rules = pointingTo(FOREIGN_SET);

    expect(editRules(rules, { ipProtection: null }, [])).toEqual(rules);
    expect(editRules(rules, { ipProtection: ALL_ON.ipProtection }, [IPV4_SET])).toEqual(
      pointingTo(IPV4_SET),
    );
  });
});
