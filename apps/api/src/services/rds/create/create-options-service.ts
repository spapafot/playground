import { DescribeKeyCommand, paginateListAliases, paginateListKeys } from '@aws-sdk/client-kms';
import {
  DescribeCertificatesCommand,
  DescribeDBClusterSnapshotsCommand,
  DescribeDBSnapshotsCommand,
  DescribeValidDBInstanceModificationsCommand,
  type DoubleRange,
  paginateDescribeDBClusterParameterGroups,
  paginateDescribeDBParameterGroups,
  paginateDescribeDBSubnetGroups,
  paginateDescribeOptionGroups,
  paginateDescribeOrderableDBInstanceOptions,
  type Range,
} from '@aws-sdk/client-rds';
import type { RdsContext } from '../rds-context.js';
import { toIsoString } from '../shared/rds-dtos.js';

// The emulator's largest page; DescribeOrderableDBInstanceOptions has its own limit
const MAX_RECORDS = 100;
const ORDERABLE_MAX_RECORDS = 1000;

/** The pickers of the create, modify and restore forms. */

export interface SubnetGroupOptionDto {
  name: string;
  description: string | null;
  vpcId: string | null;
  status: string | null;
  availabilityZones: string[];
  subnetIds: string[];
}

export async function listSubnetGroupOptions(context: RdsContext): Promise<SubnetGroupOptionDto[]> {
  const groups: SubnetGroupOptionDto[] = [];
  const pages = paginateDescribeDBSubnetGroups(
    { client: context.rds() },
    { MaxRecords: MAX_RECORDS },
  );
  for await (const page of pages) {
    for (const group of page.DBSubnetGroups ?? []) {
      const subnets = group.Subnets ?? [];
      groups.push({
        name: group.DBSubnetGroupName ?? '',
        description: group.DBSubnetGroupDescription ?? null,
        vpcId: group.VpcId ?? null,
        status: group.SubnetGroupStatus ?? null,
        availabilityZones: [
          ...new Set(subnets.flatMap((subnet) => subnet.SubnetAvailabilityZone?.Name ?? [])),
        ].sort(),
        subnetIds: subnets.flatMap((subnet) => subnet.SubnetIdentifier ?? []),
      });
    }
  }
  return groups;
}

export interface ParameterGroupOptionDto {
  name: string;
  family: string;
  description: string | null;
  isDefault: boolean;
}

function byDefaultThenName(left: ParameterGroupOptionDto, right: ParameterGroupOptionDto): number {
  if (left.isDefault !== right.isDefault) return left.isDefault ? -1 : 1;
  return left.name.localeCompare(right.name);
}

/**
 * The DB parameter groups of one family, the default first. The emulator refuses `Filters`
 * on this call, so the family is matched here.
 */
export async function listParameterGroupOptions(
  context: RdsContext,
  family: string,
): Promise<ParameterGroupOptionDto[]> {
  const groups: ParameterGroupOptionDto[] = [];
  const pages = paginateDescribeDBParameterGroups(
    { client: context.rds() },
    { MaxRecords: MAX_RECORDS },
  );
  for await (const page of pages) {
    for (const group of page.DBParameterGroups ?? []) {
      if (group.DBParameterGroupFamily !== family) continue;
      const name = group.DBParameterGroupName ?? '';
      groups.push({
        name,
        family,
        description: group.Description ?? null,
        isDefault: name.startsWith('default.'),
      });
    }
  }
  return groups.sort(byDefaultThenName);
}

export async function listClusterParameterGroupOptions(
  context: RdsContext,
  family: string,
): Promise<ParameterGroupOptionDto[]> {
  const groups: ParameterGroupOptionDto[] = [];
  const pages = paginateDescribeDBClusterParameterGroups(
    { client: context.rds() },
    { MaxRecords: MAX_RECORDS },
  );
  for await (const page of pages) {
    for (const group of page.DBClusterParameterGroups ?? []) {
      if (group.DBParameterGroupFamily !== family) continue;
      const name = group.DBClusterParameterGroupName ?? '';
      groups.push({
        name,
        family,
        description: group.Description ?? null,
        isDefault: name.startsWith('default.'),
      });
    }
  }
  return groups.sort(byDefaultThenName);
}

export interface OptionGroupOptionDto {
  name: string;
  description: string | null;
  isDefault: boolean;
}

/** The option groups of an RDS engine and major version (Aurora has none). */
export async function listOptionGroupOptions(
  context: RdsContext,
  engine: string,
  majorVersion: string,
): Promise<OptionGroupOptionDto[]> {
  const groups: OptionGroupOptionDto[] = [];
  const pages = paginateDescribeOptionGroups(
    { client: context.rds() },
    { EngineName: engine, MajorEngineVersion: majorVersion, MaxRecords: MAX_RECORDS },
  );
  for await (const page of pages) {
    for (const group of page.OptionGroupsList ?? []) {
      const name = group.OptionGroupName ?? '';
      groups.push({
        name,
        description: group.OptionGroupDescription ?? null,
        isDefault: name.startsWith('default:'),
      });
    }
  }
  return groups.sort((left, right) =>
    left.isDefault !== right.isDefault
      ? left.isDefault
        ? -1
        : 1
      : left.name.localeCompare(right.name),
  );
}

export interface KmsKeyOptionDto {
  keyId: string;
  arn: string;
  /** Without the "alias/" prefix, as the console lists them ("aws/rds"). */
  aliases: string[];
  description: string | null;
  /** AWS for AWS managed keys (aws/rds, aws/secretsmanager), CUSTOMER otherwise. */
  keyManager: string | null;
}

const ALIAS_PREFIX = 'alias/';

/** The enabled symmetric encryption keys, with their aliases. */
export async function listKmsKeyOptions(context: RdsContext): Promise<KmsKeyOptionDto[]> {
  const aliasesByKey = new Map<string, string[]>();
  for await (const page of paginateListAliases({ client: context.kms() }, {})) {
    for (const alias of page.Aliases ?? []) {
      if (!alias.TargetKeyId || !alias.AliasName) continue;
      const names = aliasesByKey.get(alias.TargetKeyId) ?? [];
      names.push(alias.AliasName.replace(ALIAS_PREFIX, ''));
      aliasesByKey.set(alias.TargetKeyId, names);
    }
  }
  const keys: KmsKeyOptionDto[] = [];
  for await (const page of paginateListKeys({ client: context.kms() }, {})) {
    for (const key of page.Keys ?? []) {
      if (!key.KeyId) continue;
      const { KeyMetadata: metadata } = await context
        .kms()
        .send(new DescribeKeyCommand({ KeyId: key.KeyId }));
      if (metadata?.KeyState !== 'Enabled' || metadata.KeyUsage !== 'ENCRYPT_DECRYPT') continue;
      if (metadata.KeySpec && metadata.KeySpec !== 'SYMMETRIC_DEFAULT') continue;
      keys.push({
        keyId: key.KeyId,
        arn: key.KeyArn ?? metadata.Arn ?? '',
        aliases: aliasesByKey.get(key.KeyId) ?? [],
        description: metadata.Description || null,
        keyManager: metadata.KeyManager ?? null,
      });
    }
  }
  return keys;
}

export interface CertificateOptionDto {
  id: string;
  type: string | null;
  validTill: string | null;
  isDefault: boolean;
}

export async function listCertificateOptions(context: RdsContext): Promise<CertificateOptionDto[]> {
  const result = await context.rds().send(new DescribeCertificatesCommand({}));
  const defaultId = result.DefaultCertificateForNewLaunches;
  return (result.Certificates ?? []).map((certificate) => ({
    id: certificate.CertificateIdentifier ?? '',
    type: certificate.CertificateType ?? null,
    validTill: toIsoString(certificate.ValidTill),
    isDefault: certificate.CertificateIdentifier === defaultId,
  }));
}

export interface StorageOptionDto {
  storageType: string;
  minStorage: number | null;
  maxStorage: number | null;
  supportsIops: boolean;
  minIops: number | null;
  maxIops: number | null;
  minIopsPerGib: number | null;
  maxIopsPerGib: number | null;
  supportsThroughput: boolean;
  minThroughput: number | null;
  maxThroughput: number | null;
  maxThroughputPerIops: number | null;
  supportsStorageAutoscaling: boolean;
}

/**
 * The storage limits of one instance class, per storage type. The shared orderable route merges
 * the types into one row; the storage section needs each type's own range (io1 starts at 100).
 */
export async function listStorageOptions(
  context: RdsContext,
  engine: string,
  engineVersion: string | undefined,
  instanceClass: string,
): Promise<StorageOptionDto[]> {
  const byType = new Map<string, StorageOptionDto>();
  const pages = paginateDescribeOrderableDBInstanceOptions(
    { client: context.rds() },
    {
      Engine: engine,
      EngineVersion: engineVersion,
      DBInstanceClass: instanceClass,
      MaxRecords: ORDERABLE_MAX_RECORDS,
    },
  );
  for await (const page of pages) {
    for (const option of page.OrderableDBInstanceOptions ?? []) {
      const storageType = option.StorageType;
      if (!storageType || byType.has(storageType)) continue;
      byType.set(storageType, {
        storageType,
        minStorage: option.MinStorageSize ?? null,
        maxStorage: option.MaxStorageSize ?? null,
        supportsIops: option.SupportsIops ?? false,
        minIops: option.MinIopsPerDbInstance ?? null,
        maxIops: option.MaxIopsPerDbInstance ?? null,
        minIopsPerGib: option.MinIopsPerGib ?? null,
        maxIopsPerGib: option.MaxIopsPerGib ?? null,
        supportsThroughput: option.SupportsStorageThroughput ?? false,
        minThroughput: option.MinStorageThroughputPerDbInstance ?? null,
        maxThroughput: option.MaxStorageThroughputPerDbInstance ?? null,
        maxThroughputPerIops: option.MaxStorageThroughputPerIops ?? null,
        supportsStorageAutoscaling: option.SupportsStorageAutoscaling ?? false,
      });
    }
  }
  return [...byType.values()];
}

export interface RangeDto {
  from: number | null;
  to: number | null;
  step: number | null;
}

export interface ValidStorageDto {
  storageType: string;
  sizeRanges: RangeDto[];
  iopsRanges: RangeDto[];
  iopsToStorageRatio: { from: number | null; to: number | null } | null;
  throughputRanges: RangeDto[];
  supportsStorageAutoscaling: boolean;
}

function toRangeDtos(ranges: Range[] | undefined): RangeDto[] {
  return (ranges ?? []).map((range) => ({
    from: range.From ?? null,
    to: range.To ?? null,
    step: range.Step ?? null,
  }));
}

function toRatioDto(ratios: DoubleRange[] | undefined) {
  const ratio = ratios?.[0];
  return ratio ? { from: ratio.From ?? null, to: ratio.To ?? null } : null;
}

/** What Modify DB instance may change the storage to. */
export async function getValidModifications(
  context: RdsContext,
  id: string,
): Promise<ValidStorageDto[]> {
  const result = await context
    .rds()
    .send(new DescribeValidDBInstanceModificationsCommand({ DBInstanceIdentifier: id }));
  return (result.ValidDBInstanceModificationsMessage?.Storage ?? []).map((storage) => ({
    storageType: storage.StorageType ?? '',
    sizeRanges: toRangeDtos(storage.StorageSize),
    iopsRanges: toRangeDtos(storage.ProvisionedIops),
    iopsToStorageRatio: toRatioDto(storage.IopsToStorageRatio),
    throughputRanges: toRangeDtos(storage.ProvisionedStorageThroughput),
    supportsStorageAutoscaling: storage.SupportsStorageAutoscaling ?? false,
  }));
}

export interface InstanceSnapshotSourceDto {
  id: string;
  arn: string;
  instanceId: string | null;
  status: string;
  engine: string;
  engineVersion: string;
  storageType: string | null;
  allocatedStorage: number | null;
  iops: number | null;
  port: number | null;
  availabilityZone: string | null;
  encrypted: boolean;
  masterUsername: string | null;
  optionGroupName: string | null;
  vpcId: string | null;
  createTime: string | null;
}

function notFound(name: string, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 404 } });
}

/** The source of Restore snapshot; throws DBSnapshotNotFoundFault (404). */
export async function getInstanceSnapshotSource(
  context: RdsContext,
  id: string,
): Promise<InstanceSnapshotSourceDto> {
  const result = await context
    .rds()
    .send(new DescribeDBSnapshotsCommand({ DBSnapshotIdentifier: id }));
  const snapshot = result.DBSnapshots?.[0];
  if (!snapshot) throw notFound('DBSnapshotNotFoundFault', `DBSnapshot ${id} not found.`);
  return {
    id: snapshot.DBSnapshotIdentifier ?? id,
    arn: snapshot.DBSnapshotArn ?? '',
    instanceId: snapshot.DBInstanceIdentifier ?? null,
    status: snapshot.Status ?? 'unknown',
    engine: snapshot.Engine ?? '',
    engineVersion: snapshot.EngineVersion ?? '',
    storageType: snapshot.StorageType ?? null,
    allocatedStorage: snapshot.AllocatedStorage ?? null,
    iops: snapshot.Iops ?? null,
    port: snapshot.Port ?? null,
    availabilityZone: snapshot.AvailabilityZone ?? null,
    encrypted: snapshot.Encrypted ?? false,
    masterUsername: snapshot.MasterUsername ?? null,
    optionGroupName: snapshot.OptionGroupName ?? null,
    vpcId: snapshot.VpcId ?? null,
    createTime: toIsoString(snapshot.SnapshotCreateTime),
  };
}

export interface ClusterSnapshotSourceDto {
  id: string;
  arn: string;
  clusterId: string | null;
  status: string;
  engine: string;
  engineVersion: string;
  storageType: string | null;
  encrypted: boolean;
  masterUsername: string | null;
  vpcId: string | null;
  createTime: string | null;
}

/** The source of Restore snapshot for a cluster; throws DBClusterSnapshotNotFoundFault (404). */
export async function getClusterSnapshotSource(
  context: RdsContext,
  id: string,
): Promise<ClusterSnapshotSourceDto> {
  const result = await context
    .rds()
    .send(new DescribeDBClusterSnapshotsCommand({ DBClusterSnapshotIdentifier: id }));
  const snapshot = result.DBClusterSnapshots?.[0];
  if (!snapshot) {
    throw notFound('DBClusterSnapshotNotFoundFault', `DBClusterSnapshot ${id} not found.`);
  }
  return {
    id: snapshot.DBClusterSnapshotIdentifier ?? id,
    arn: snapshot.DBClusterSnapshotArn ?? '',
    clusterId: snapshot.DBClusterIdentifier ?? null,
    status: snapshot.Status ?? 'unknown',
    engine: snapshot.Engine ?? '',
    engineVersion: snapshot.EngineVersion ?? '',
    storageType: snapshot.StorageType ?? null,
    encrypted: snapshot.StorageEncrypted ?? false,
    masterUsername: snapshot.MasterUsername ?? null,
    vpcId: snapshot.VpcId ?? null,
    createTime: toIsoString(snapshot.SnapshotCreateTime),
  };
}
