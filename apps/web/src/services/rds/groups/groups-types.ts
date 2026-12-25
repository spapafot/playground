import type { ParameterGroupKind } from '../rds-paths';

// The shapes the groups routes answer (apps/api/src/services/rds/groups/*-service.ts); a
// missing value is null

export interface SubnetGroupSubnet {
  id: string;
  availabilityZone: string | null;
  status: string | null;
}

export interface SubnetGroup {
  name: string;
  arn: string;
  description: string;
  status: string | null;
  vpcId: string | null;
  subnets: SubnetGroupSubnet[];
  supportedNetworkTypes: string[];
}

export interface SubnetGroupInput {
  name: string;
  description: string;
  subnetIds: string[];
}

export interface ModifySubnetGroupInput extends SubnetGroupInput {
  /** What the form was opened with: the API applies the difference. */
  loaded: Omit<SubnetGroupInput, 'name'>;
}

export interface ParameterGroup {
  name: string;
  arn: string;
  family: string;
  description: string;
  kind: ParameterGroupKind;
  isDefault: boolean;
}

export interface Parameter {
  name: string;
  value: string | null;
  description: string | null;
  source: string | null;
  applyType: string | null;
  dataType: string | null;
  allowedValues: string | null;
  isModifiable: boolean;
  applyMethod: string | null;
  minimumEngineVersion: string | null;
}

export interface ParameterGroupInput {
  name: string;
  family: string;
  description: string;
}

export type ApplyMethod = 'immediate' | 'pending-reboot';

export interface ParameterChange {
  name: string;
  value: string;
  applyMethod: ApplyMethod;
}

export interface OptionSetting {
  name: string;
  value: string | null;
  description: string | null;
  isModifiable: boolean;
}

export interface OptionGroupOption {
  name: string;
  description: string | null;
  persistent: boolean;
  permanent: boolean;
  port: number | null;
  version: string | null;
  settings: OptionSetting[];
}

export interface OptionGroup {
  name: string;
  arn: string;
  description: string;
  engine: string;
  majorEngineVersion: string;
  isDefault: boolean;
  options: OptionGroupOption[];
  copiedFrom: string | null;
  copyTime: string | null;
}

export interface OptionGroupInput {
  name: string;
  description: string;
  engine: string;
  majorEngineVersion: string;
}

/** The new name and description of a copied parameter or option group. */
export interface CopyTarget {
  name: string;
  description: string;
}
