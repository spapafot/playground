import { describe, expect, it } from 'vitest';

import {
  formatCompatibilities,
  formatCpuUnits,
  formatMemoryMib,
  formatOperatingSystem,
  roleNameOfArn,
} from './task-definitions-format';

describe('task definition formatting', () => {
  it.each([
    [256, '.25 vCPU'],
    ['512', '.5 vCPU'],
    ['1024', '1 vCPU'],
    [16384, '16 vCPU'],
    [undefined, '-'],
  ])('should name %s CPU units %s', (units, expected) => {
    expect(formatCpuUnits(units)).toBe(expected);
  });

  it.each([
    ['512', '.5 GB'],
    [3072, '3 GB'],
    ['122880', '120 GB'],
    ['', '-'],
  ])('should name %s MiB %s', (mib, expected) => {
    expect(formatMemoryMib(mib)).toBe(expected);
  });

  it('should name the operating system and architecture as the console does', () => {
    expect(
      formatOperatingSystem({ operatingSystemFamily: 'LINUX', cpuArchitecture: 'ARM64' }),
    ).toBe('Linux/ARM64');
    expect(
      formatOperatingSystem({
        operatingSystemFamily: 'WINDOWS_SERVER_2022_CORE',
        cpuArchitecture: 'X86_64',
      }),
    ).toBe('Windows Server 2022 Core/X86_64');
    expect(formatOperatingSystem(undefined)).toBe('-');
  });

  it('should name the launch types for the app environment', () => {
    expect(formatCompatibilities(['FARGATE', 'MANAGED_INSTANCES'])).toBe(
      'Fargate, Managed Instances',
    );
    expect(formatCompatibilities([])).toBe('-');
  });

  it('should read the role name after the role path', () => {
    expect(roleNameOfArn('arn:aws:iam::000000000000:role/service-role/ecsTaskExecutionRole')).toBe(
      'ecsTaskExecutionRole',
    );
  });
});
