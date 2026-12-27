import { describe, expect, it } from 'vitest';

import { testBlueprints, testBundles } from '../lightsail-test-data';
import {
  blueprintsOf,
  type InstancePlanType,
  NOT_AVAILABLE_FOR_BLUEPRINT,
  NOT_AVAILABLE_FOR_SNAPSHOT,
  parseInstanceCount,
  platformOf,
  selectedBundleId,
  sizeOptions,
} from './create/create-instance-model';
import { ipv6OnlyProblem } from './create/instance-plan-types';
import {
  applicationOf,
  formatPorts,
  formatSources,
  isValidSource,
  parsePortRange,
  replaceRows,
  rowsFor,
} from './instance/firewall-rules';
import {
  defaultInstanceName,
  formatOperationType,
  formatPlan,
  instanceNamesFor,
  nextDiskPath,
} from './instances-format';
import type { FirewallRule } from './instances-types';

describe('instance names', () => {
  it.each([
    ['Ubuntu 24 04', 'Ubuntu_24_04-1'],
    ['Amazon Linux 2023', 'Amazon_Linux_2023-1'],
    ['cPanel & WHM', 'cPanel_WHM-1'],
    ['', 'Instance-1'],
  ])('should name an instance of %s %s by default', (blueprintName, expected) => {
    expect(defaultInstanceName(blueprintName)).toBe(expected);
  });

  it('should count a trailing number up for several instances', () => {
    expect(instanceNamesFor('Ubuntu-1', 3)).toEqual(['Ubuntu-1', 'Ubuntu-2', 'Ubuntu-3']);
  });

  it('should append -1, -2 to a name without a trailing number', () => {
    expect(instanceNamesFor('web', 2)).toEqual(['web-1', 'web-2']);
    expect(instanceNamesFor(' web ', 1)).toEqual(['web']);
  });

  it.each([
    ['1', 1],
    ['20', 20],
    ['0', null],
    ['21', null],
    ['1.5', null],
    ['', null],
  ])('should read the count %s as %s', (text, expected) => {
    expect(parseInstanceCount(text)).toBe(expected);
  });
});

describe('instance formatting', () => {
  it('should write the plan as the cards show it', () => {
    expect(formatPlan({ ramSizeInGb: 0.5, cpuCount: 2, diskSizeInGb: 20 })).toBe(
      '512 MB RAM, 2 vCPUs, 20 GB SSD',
    );
  });

  it('should write an operation type in sentence case', () => {
    expect(formatOperationType('PutInstancePublicPorts')).toBe('Put instance public ports');
    expect(formatOperationType(null)).toBe('-');
  });

  it('should give the next free disk path from /dev/xvdf', () => {
    expect(nextDiskPath(['/dev/xvda'])).toBe('/dev/xvdf');
    expect(nextDiskPath(['/dev/xvda', '/dev/xvdf', '/dev/xvdg'])).toBe('/dev/xvdh');
  });
});

const GENERAL_DUAL_STACK: InstancePlanType = { planType: 'general', networkType: 'dualstack' };

describe('create instance sizes', () => {
  const windows = testBlueprints.find((blueprint) => blueprint.platform === 'WINDOWS');

  it('should sort the platforms the way the tiles count them', () => {
    expect(blueprintsOf(testBlueprints, 'linux-apps').map((b) => b.blueprintId)).toEqual([
      'wordpress',
      'nodejs',
    ]);
    expect(windows && platformOf(windows)).toBe('windows');
    expect(blueprintsOf(testBlueprints, 'linux-os')).toHaveLength(2);
  });

  it('should offer only Windows sizes for Windows and disable those below its minimum power', () => {
    // Act
    const options = sizeOptions(
      testBundles,
      { platform: 'WINDOWS', minPower: 500 },
      GENERAL_DUAL_STACK,
      'price',
    );

    // Assert
    expect(options.map((option) => [option.bundle.bundleId, option.unavailableReason])).toEqual([
      ['nano_win_3_0', NOT_AVAILABLE_FOR_BLUEPRINT],
      ['micro_win_3_0', null],
    ]);
    expect(selectedBundleId(options, undefined)).toBe('micro_win_3_0');
  });

  it('should offer the sizes of the chosen plan type and network type only', () => {
    // Arrange
    const linux = { platform: 'LINUX_UNIX', minPower: 0 };
    const idsOf = (plan: InstancePlanType) =>
      sizeOptions(testBundles, linux, plan, 'price').map((option) => option.bundle.bundleId);

    // Act and Assert
    expect(idsOf(GENERAL_DUAL_STACK)).toEqual(['nano_3_0', 'micro_3_0']);
    expect(idsOf({ planType: 'general', networkType: 'ipv6' })).toEqual([
      'nano_ipv6_3_0',
      'micro_ipv6_3_0',
    ]);
    expect(idsOf({ planType: 'memory', networkType: 'dualstack' })).toEqual(['m_large_1_0']);
  });

  it('should keep the size of the same name, or else take the cheapest', () => {
    // Arrange
    const options = sizeOptions(
      testBundles,
      { platform: 'LINUX_UNIX', minPower: 0 },
      { planType: 'general', networkType: 'ipv6' },
      'price',
    );
    const bundle = (id: string) => testBundles.find((candidate) => candidate.bundleId === id);

    // Act and Assert
    expect(selectedBundleId(options, bundle('micro_3_0'))).toBe('micro_ipv6_3_0');
    expect(selectedBundleId(options, bundle('m_large_1_0'))).toBe('nano_ipv6_3_0');
    expect(selectedBundleId(options, undefined)).toBe('nano_ipv6_3_0');
    expect(selectedBundleId([], undefined)).toBeNull();
  });

  it('should say why an IPv6-only plan is not possible', () => {
    // Arrange
    const ubuntu = { name: 'Ubuntu', supportsIpv6Only: true };
    const wordpress = { name: 'Wordpress', supportsIpv6Only: false };

    // Act and Assert
    expect(ipv6OnlyProblem(testBundles, 'general', ubuntu)).toBeNull();
    expect(ipv6OnlyProblem(testBundles, 'general', wordpress)).toBe(
      "Wordpress isn't compatible with an IPv6-only instance plan.",
    );
    expect(ipv6OnlyProblem(testBundles, 'memory', ubuntu)).toBe(
      'Memory-optimized plans have no IPv6-only size.',
    );
  });

  it('should disable sizes whose disk is smaller than the snapshot', () => {
    // Act
    const options = sizeOptions(
      testBundles,
      { platform: 'LINUX_UNIX', minPower: 0, minDiskSizeInGb: 40 },
      GENERAL_DUAL_STACK,
      'memory',
    );

    // Assert
    expect(options.map((option) => [option.bundle.bundleId, option.unavailableReason])).toEqual([
      ['nano_3_0', NOT_AVAILABLE_FOR_SNAPSHOT],
      ['micro_3_0', null],
    ]);
  });
});

describe('firewall rules', () => {
  const rules: FirewallRule[] = [
    {
      protocol: 'tcp',
      fromPort: 22,
      toPort: 22,
      cidrs: ['0.0.0.0/0'],
      ipv6Cidrs: ['::/0'],
      cidrListAliases: [],
    },
    {
      protocol: 'icmpv6',
      fromPort: 128,
      toPort: -1,
      cidrs: [],
      ipv6Cidrs: ['2001:db8::/32'],
      cidrListAliases: [],
    },
  ];

  it('should split one rule into the IPv4 and the IPv6 table', () => {
    expect(rowsFor(rules, 'ipv4')).toHaveLength(1);
    expect(rowsFor(rules, 'ipv6').map((row) => row.protocol)).toEqual(['tcp', 'icmpv6']);
  });

  it('should keep the IPv6 sources when the IPv4 rows change', () => {
    // Arrange
    const ipv4Rows = [
      ...rowsFor(rules, 'ipv4'),
      {
        protocol: 'tcp' as const,
        fromPort: 443,
        toPort: 443,
        sources: ['10.0.0.0/8'],
        aliases: [],
      },
    ];

    // Act
    const next = replaceRows(rules, 'ipv4', ipv4Rows);

    // Assert
    expect(next).toEqual([
      { ...rules[0], cidrs: ['0.0.0.0/0'], ipv6Cidrs: ['::/0'] },
      {
        protocol: 'tcp',
        fromPort: 443,
        toPort: 443,
        cidrs: ['10.0.0.0/8'],
        ipv6Cidrs: [],
        cidrListAliases: [],
      },
      rules[1],
    ]);
  });

  it('should drop only the IPv4 part of a rule deleted from the IPv4 table', () => {
    // Act
    const next = replaceRows(rules, 'ipv4', []);

    // Assert
    expect(next).toEqual([{ ...rules[0], cidrs: [] }, rules[1]]);
  });

  it('should name presets and describe ports and sources', () => {
    // Arrange
    const [ssh, ping] = rowsFor(rules, 'ipv6');
    if (!ssh || !ping) throw new Error('Missing rows');

    // Assert
    expect(applicationOf(ssh).label).toBe('SSH');
    expect(applicationOf(ping).label).toBe('Ping (ICMPv6)');
    expect(applicationOf({ protocol: 'tcp', fromPort: 8080, toPort: 8080 }).label).toBe('Custom');
    expect(formatPorts(ping)).toBe('Type 128, all codes');
    expect(formatPorts({ protocol: 'udp', fromPort: 8000, toPort: 8100 })).toBe('8000 - 8100');
    expect(formatSources(ssh, 'ipv6')).toBe('Any IPv6 address');
  });

  it.each([
    ['22', [22, 22]],
    ['8000-8100', [8000, 8100]],
    ['8000 - 8100', [8000, 8100]],
    ['90-80', null],
    ['70000', null],
    ['ssh', null],
  ])('should read the port range %s', (text, expected) => {
    expect(parsePortRange(text)).toEqual(expected);
  });

  it('should check sources by family', () => {
    expect(isValidSource('192.0.2.0/24', 'ipv4')).toBe(true);
    expect(isValidSource('192.0.2.1', 'ipv4')).toBe(true);
    expect(isValidSource('192.0.2.0/33', 'ipv4')).toBe(false);
    expect(isValidSource('2001:db8::/32', 'ipv6')).toBe(true);
    expect(isValidSource('10.0.0.0/8', 'ipv6')).toBe(false);
  });
});
