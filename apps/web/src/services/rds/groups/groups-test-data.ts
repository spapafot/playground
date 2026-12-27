import { screen, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';

import type { SubnetSummary } from '../../ec2/shared/ec2-shared-types';
import type { EngineVersion } from '../rds-types';
import type {
  AvailableOption,
  OptionGroup,
  OptionGroupOption,
  OptionSetting,
  Parameter,
  ParameterGroup,
  SubnetGroup,
} from './groups-types';

export const VPC_ID = 'vpc-00000000000000001';
export const SUBNET_A = 'subnet-00000000000000007';
export const SUBNET_B = 'subnet-00000000000000009';
export const SUBNET_C = 'subnet-0000000000000000b';

const ZONES: Record<string, string> = {
  [SUBNET_A]: 'us-east-1a',
  [SUBNET_B]: 'us-east-1b',
  [SUBNET_C]: 'us-east-1c',
};

export const EC2_SUBNETS: SubnetSummary[] = [SUBNET_A, SUBNET_B, SUBNET_C].map(
  (subnetId, index) => ({
    subnetId,
    name: index === 0 ? 'public-a' : null,
    vpcId: VPC_ID,
    availabilityZone: ZONES[subnetId] ?? null,
    availabilityZoneId: `use1-az${index + 1}`,
    cidrBlock: `172.31.${index * 16}.0/20`,
    availableIpAddressCount: 4091,
    defaultForAz: true,
    mapPublicIpOnLaunch: true,
    state: 'available',
  }),
);

/** The EC2 lookups the subnet group form and details page read. */
export const networkRoutes = {
  '/api/ec2/network/vpcs': {
    body: {
      vpcs: [
        {
          vpcId: VPC_ID,
          name: null,
          cidrBlock: '172.31.0.0/16',
          isDefault: true,
          state: 'available',
        },
      ],
    },
  },
  '/api/ec2/network/subnets': { body: { subnets: EC2_SUBNETS } },
  [`/api/ec2/network/subnets?vpcId=${VPC_ID}`]: { body: { subnets: EC2_SUBNETS } },
};

export function createSubnetGroup(
  name: string,
  subnetIds: string[] = [SUBNET_A, SUBNET_B],
): SubnetGroup {
  return {
    name,
    arn: `arn:aws:rds:us-east-1:000000000000:subgrp:${name}`,
    description: `${name} description`,
    status: 'Complete',
    vpcId: VPC_ID,
    subnets: subnetIds.map((id) => ({ id, availabilityZone: ZONES[id] ?? null, status: 'Active' })),
    supportedNetworkTypes: ['IPV4'],
  };
}

export function createParameterGroup(
  name: string,
  overrides: Partial<ParameterGroup> = {},
): ParameterGroup {
  return {
    name,
    arn: `arn:aws:rds:us-east-1:000000000000:pg:${name}`,
    family: 'postgres16',
    description: `${name} description`,
    kind: 'instance',
    isDefault: name.startsWith('default.'),
    ...overrides,
  };
}

export function createParameter(name: string, overrides: Partial<Parameter> = {}): Parameter {
  return {
    name,
    value: '4096',
    description: `About ${name}`,
    source: 'engine-default',
    applyType: 'dynamic',
    dataType: 'integer',
    allowedValues: '64-2147483647',
    isModifiable: true,
    applyMethod: 'pending-reboot',
    minimumEngineVersion: null,
    ...overrides,
  };
}

export function createOptionGroup(name: string, overrides: Partial<OptionGroup> = {}): OptionGroup {
  return {
    name,
    arn: `arn:aws:rds:us-east-1:000000000000:og:${name}`,
    description: `${name} description`,
    engine: 'mysql',
    majorEngineVersion: '8.0',
    isDefault: name.startsWith('default:'),
    options: [],
    copiedFrom: null,
    copyTime: null,
    ...overrides,
  };
}

function createSetting(
  name: string,
  value: string,
  overrides: Partial<OptionSetting> = {},
): OptionSetting {
  return {
    name,
    value,
    defaultValue: value,
    description: null,
    allowedValues: null,
    isModifiable: true,
    isCollection: false,
    ...overrides,
  };
}

const AUDIT_SETTINGS: OptionSetting[] = [
  createSetting('SERVER_AUDIT', 'FORCE_PLUS_PERMANENT', { isModifiable: false }),
  createSetting('SERVER_AUDIT_EVENTS', 'CONNECT,QUERY', {
    allowedValues: 'CONNECT,QUERY,QUERY_DDL',
    isCollection: true,
  }),
  createSetting('SERVER_AUDIT_FILE_ROTATIONS', '9', { allowedValues: '0-100' }),
  createSetting('SERVER_AUDIT_EXCL_USERS', ''),
];
const MEMCACHED_SETTINGS: OptionSetting[] = [
  createSetting('INNODB_API_ENABLE_MDL', '0', { allowedValues: '0,1' }),
];

/** The options that RDS has for MySQL. */
export const AVAILABLE_OPTIONS: AvailableOption[] = [
  {
    name: 'MARIADB_AUDIT_PLUGIN',
    description: 'MariaDB Audit Plugin',
    persistent: false,
    permanent: false,
    requiresPort: false,
    defaultPort: null,
    settings: AUDIT_SETTINGS,
  },
  {
    name: 'MEMCACHED',
    description: 'Memcached interface to InnoDB',
    persistent: false,
    permanent: false,
    requiresPort: true,
    defaultPort: 11211,
    settings: MEMCACHED_SETTINGS,
  },
];

export const AUDIT_OPTION: OptionGroupOption = {
  name: 'MARIADB_AUDIT_PLUGIN',
  description: 'MariaDB Audit Plugin',
  persistent: false,
  permanent: false,
  port: null,
  securityGroupIds: [],
  version: null,
  settings: AUDIT_SETTINGS,
};

export const MEMCACHED_OPTION: OptionGroupOption = {
  name: 'MEMCACHED',
  description: 'Memcached interface to InnoDB',
  persistent: false,
  permanent: false,
  port: 11211,
  securityGroupIds: ['sg-00000000000000013'],
  version: null,
  settings: MEMCACHED_SETTINGS,
};

/** The option with other stored values. */
export function withSettings(
  option: OptionGroupOption,
  values: Record<string, string>,
): OptionGroupOption {
  return {
    ...option,
    settings: option.settings.map((setting) => ({
      ...setting,
      value: values[setting.name] ?? setting.value,
    })),
  };
}

export function engineVersion(
  engine: string,
  version: string,
  family: string,
  majorVersion: string,
): EngineVersion {
  return {
    engine,
    version,
    majorVersion,
    description: null,
    parameterGroupFamily: family,
    isDefault: false,
    supportsReadReplica: true,
    exportableLogTypes: [],
    supportedCaCertificates: [],
    supportedEngineModes: [],
  };
}

export const ENGINE_VERSIONS: EngineVersion[] = [
  engineVersion('aurora-mysql', '5.7.mysql_aurora.2.11.1', 'aurora-mysql5.7', '5.7'),
  engineVersion('aurora-mysql', '8.0.mysql_aurora.3.10.3', 'aurora-mysql8.0', '8.0'),
  engineVersion('aurora-postgresql', '17.9', 'aurora-postgresql17', '17'),
  engineVersion('mysql', '8.0.40', 'mysql8.0', '8.0'),
  engineVersion('mysql', '8.4.4', 'mysql8.4', '8.4'),
  engineVersion('postgres', '16.4', 'postgres16', '16'),
  engineVersion('mariadb', '11.4.4', 'mariadb11.4', '11.4'),
];

/** Opens a Cloudscape select or multiselect from its trigger and returns its options. */
export async function openSelect(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(screen.getByRole('button', { name }));
  return within(screen.getByRole('listbox'));
}
