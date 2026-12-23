import { describe, expect, it } from 'vitest';

import { groupAmiProducts } from '../images/ami-catalog';
import { createInstanceType } from '../instances/instances-test-data';
import { armImage, image, windowsImage } from '../volumes/ebs-test-data';
import { buildCliPreview } from './cli-preview';
import { defaultImageOf, imageForType, quickStartProducts, usernameOf } from './image-choices';
import {
  instanceTypeForArchitecture,
  offeredInstanceTypes,
  toInstanceTypeOption,
} from './instance-type-options';

const EMULATOR = { endpoint: 'https://127.0.0.1:9297', region: 'us-east-1' };

describe('buildCliPreview', () => {
  it('should create the group, authorize its rules and run the instances', () => {
    // Arrange
    const preview = {
      createSecurityGroup: { GroupName: 'launch-wizard-1', Description: "it's new" },
      authorizeSecurityGroupIngress: { GroupId: '<new security group id>' },
      runInstances: { MinCount: 1, MaxCount: 1, ImageId: 'ami-1' },
    };

    // Act
    const text = buildCliPreview(preview, EMULATOR);

    // Assert
    const commands = text.split('\n\n');
    expect(commands).toHaveLength(4);
    expect(commands[0]).toContain('aws ec2 create-security-group \\');
    expect(commands[0]).toContain('--endpoint-url https://127.0.0.1:9297');
    expect(commands[0]).toContain(`"Description": "it'\\''s new"`);
    expect(commands[1]).toBe(
      '# Replace <new security group id> below with the GroupId it returns.',
    );
    expect(commands[2]).toContain('aws ec2 authorize-security-group-ingress');
    expect(commands[3]).toContain('aws ec2 run-instances');
  });

  it('should give only run-instances without a new group', () => {
    // Act
    const text = buildCliPreview(
      { createSecurityGroup: null, authorizeSecurityGroupIngress: null, runInstances: {} },
      EMULATOR,
    );

    // Assert
    expect(text.startsWith('aws ec2 run-instances')).toBe(true);
  });
});

describe('instance-type-options', () => {
  it('should lay the option out as captured, with "-" for missing prices', () => {
    // Arrange
    const type = createInstanceType('t3.micro', { freeTierEligible: true });

    // Act
    const option = toInstanceTypeOption(type);

    // Assert
    expect(option).toEqual({
      value: 't3.micro',
      label: 't3.micro',
      labelTag: 'Free tier eligible',
      tags: [
        'Family: t3',
        '2 vCPU',
        '1 GiB Memory',
        'Current generation: true',
        'On-Demand SUSE base pricing: -',
        'On-Demand RHEL base pricing: -',
        'On-Demand Linux base pricing: 0.012 USD per Hour',
        'On-Demand Ubuntu Pro base pricing: -',
        'On-Demand Windows base pricing: 0.0212 USD per Hour',
      ],
    });
  });

  it('should offer the AMI architecture and the current generation only', () => {
    // Arrange
    const types = [
      createInstanceType('t3.micro'),
      createInstanceType('t2.micro', { currentGeneration: false, architecture: 'i386, x86_64' }),
      createInstanceType('t4g.micro', { architecture: 'arm64' }),
    ];

    // Act
    const current = offeredInstanceTypes(types, {
      architecture: 'x86_64',
      allGenerations: false,
      selected: null,
    });
    const all = offeredInstanceTypes(types, {
      architecture: 'x86_64',
      allGenerations: true,
      selected: null,
    });

    // Assert
    expect(current.map((type) => type.instanceType)).toEqual(['t3.micro']);
    expect(all.map((type) => type.instanceType)).toEqual(['t2.micro', 't3.micro']);
  });

  it('should move to t4g.micro when an Arm AMI is chosen', () => {
    // Arrange
    const types = [
      createInstanceType('t3.micro'),
      createInstanceType('t4g.micro', { architecture: 'arm64' }),
    ];

    // Act
    const next = instanceTypeForArchitecture(types, 't3.micro', 'arm64');

    // Assert
    expect(next).toBe('t4g.micro');
  });
});

describe('image-choices', () => {
  it('should start on Amazon Linux 2023 x86 and give Windows its username', () => {
    // Arrange
    const products = groupAmiProducts([armImage(), image(), windowsImage()]);

    // Act
    const defaultImage = defaultImageOf(products);
    const windows = quickStartProducts(products, 'windows')[0];

    // Assert
    expect(defaultImage?.imageId).toBe('ami-0000000000000004c');
    expect(windows && usernameOf(windows)).toBe('Administrator');
  });

  it('should take the build of the product that runs on the instance type', () => {
    const products = groupAmiProducts([armImage(), image(), windowsImage()]);
    const armType = createInstanceType('t4g.micro', { architecture: 'arm64' });

    expect(imageForType(products, image(), armType)).toEqual(armImage());
    expect(imageForType(products, image(), createInstanceType('t3.micro'))).toEqual(image());
    expect(imageForType(products, image(), undefined)).toEqual(image());
    // Windows has no build for Arm
    expect(imageForType(products, windowsImage(), armType)).toEqual(windowsImage());
  });

  it.each([
    ['ubuntu', 'ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-20250620', 'ubuntu'],
    ['red-hat', 'RHEL-10.0.0_HVM-20250513-x86_64-0-Hourly2-GP3', 'ec2-user'],
    ['suse', 'suse-sles-16-0-v20251104-hvm-ssd-x86_64', 'ec2-user'],
  ] as const)('should start the %s tile on %s with the user %s', (family, name, username) => {
    // Arrange: a newer build that the tile must not start on
    const other = { ubuntu: null, 'red-hat': 'RHEL-9.6.0_HVM-x86_64', suse: 'suse-sles-sap-16-0' };
    const products = groupAmiProducts([
      image(),
      image({ imageId: 'ami-0a', name, description: 'first' }),
      image({
        imageId: 'ami-0b',
        name: other[family] ?? 'ubuntu/images/hvm-ssd/ubuntu-focal-20.04-amd64-server',
        description: 'second',
        creationDate: other[family] ? '2026-01-01T00:00:00.000Z' : '2020-01-01T00:00:00.000Z',
      }),
    ]);

    // Act
    const defaultImage = defaultImageOf(products, family);
    const [product] = quickStartProducts(products, family);

    // Assert
    expect(defaultImage?.imageId).toBe('ami-0a');
    expect(product && usernameOf(product)).toBe(username);
  });
});
