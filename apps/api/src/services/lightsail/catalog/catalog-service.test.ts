import { describe, expect, it } from 'vitest';
import { toBlueprintSummary } from './catalog-service.js';

describe('toBlueprintSummary', () => {
  it.each([
    ['an operating system', { group: 'ubuntu_24_04', type: 'os', platform: 'LINUX_UNIX' }, true],
    [
      'Windows with SQL Server',
      { group: 'windows_2022_sql', type: 'app', platform: 'WINDOWS' },
      true,
    ],
    ['LAMP', { group: 'lamp-bitnami', type: 'app', platform: 'LINUX_UNIX' }, true],
    ['WordPress', { group: 'wordpress', type: 'app', platform: 'LINUX_UNIX' }, false],
  ] as const)('should tell whether %s runs on an IPv6-only plan', (_label, blueprint, expected) => {
    expect(toBlueprintSummary(blueprint).supportsIpv6Only).toBe(expected);
  });
});
