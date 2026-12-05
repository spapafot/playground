import {
  DescribeKeyCommand,
  type KMSClient,
  type KeyMetadata,
  paginateListAliases,
  paginateListKeys,
} from '@aws-sdk/client-kms';
import {
  type DBCluster,
  type DBInstance,
  type RDSClient,
  paginateDescribeDBClusters,
  paginateDescribeDBInstances,
} from '@aws-sdk/client-rds';

export const DEFAULT_KEY_ALIAS = 'aws/secretsmanager';
const ALIAS_PREFIX = 'alias/';
const DOCUMENTDB_ENGINE = 'docdb';
// Engines that the RDS secret type does not cover: DocumentDB has its own type, Neptune none
const NOT_RDS_ENGINES = new Set([DOCUMENTDB_ENGINE, 'neptune']);
// The emulator publishes the address its listener bound inside the container; a client on this
// machine dials the emulator's host instead (docker-compose.yml publishes the listener ports)
const WILDCARD_HOSTS = new Set(['0.0.0.0', '::', '[::]']);

export interface EncryptionKeyDto {
  /** The value to send as KmsKeyId; null for the default key, which is sent as nothing. */
  keyId: string | null;
  /** "aws/secretsmanager", a customer alias without "alias/", or null for a key with none. */
  alias: string | null;
  /** The key ARN; for the default key, the ARN of its alias. */
  keyArn: string | null;
  isDefault: boolean;
}

export type DatabaseType = 'rds' | 'docdb';

export interface DatabaseDto {
  identifier: string;
  engine: string;
  status: string;
  createdDate: string | null;
  host: string | null;
  port: number | null;
  dbName: string | null;
}

function isUsableCustomerKey(metadata: KeyMetadata | undefined): metadata is KeyMetadata {
  return (
    metadata?.KeyManager === 'CUSTOMER' &&
    metadata.KeyState === 'Enabled' &&
    metadata.KeyUsage === 'ENCRYPT_DECRYPT' &&
    metadata.KeySpec === 'SYMMETRIC_DEFAULT'
  );
}

export function dialableHost(address: string | undefined, emulatorHost: string): string | null {
  if (!address) return null;
  return WILDCARD_HOSTS.has(address) ? emulatorHost : address;
}

export function toInstanceDatabase(instance: DBInstance, emulatorHost: string): DatabaseDto {
  return {
    identifier: instance.DBInstanceIdentifier ?? '',
    engine: instance.Engine ?? '',
    status: instance.DBInstanceStatus ?? '',
    createdDate: instance.InstanceCreateTime?.toISOString() ?? null,
    host: dialableHost(instance.Endpoint?.Address, emulatorHost),
    port: instance.Endpoint?.Port ?? null,
    dbName: instance.DBName ?? null,
  };
}

export function toClusterDatabase(cluster: DBCluster, emulatorHost: string): DatabaseDto {
  return {
    identifier: cluster.DBClusterIdentifier ?? '',
    engine: cluster.Engine ?? '',
    status: cluster.Status ?? '',
    createdDate: cluster.ClusterCreateTime?.toISOString() ?? null,
    host: dialableHost(cluster.Endpoint, emulatorHost),
    port: cluster.Port ?? null,
    dbName: cluster.DatabaseName ?? null,
  };
}

export interface LookupsServiceOptions {
  getKmsClient: () => KMSClient;
  getRdsClient: () => RDSClient;
  emulatorHost: string;
}

export function createLookupsService({
  getKmsClient,
  getRdsClient,
  emulatorHost,
}: LookupsServiceOptions) {
  /** The default key first, then every enabled symmetric customer managed key. */
  async function listEncryptionKeys(): Promise<EncryptionKeyDto[]> {
    const aliasesByKeyId = new Map<string, string>();
    let defaultKeyArn: string | null = null;
    for await (const page of paginateListAliases({ client: getKmsClient() }, {})) {
      for (const alias of page.Aliases ?? []) {
        const name = alias.AliasName?.slice(ALIAS_PREFIX.length);
        if (!name || !alias.TargetKeyId) continue;
        if (name === DEFAULT_KEY_ALIAS) defaultKeyArn = alias.AliasArn ?? null;
        if (!aliasesByKeyId.has(alias.TargetKeyId)) aliasesByKeyId.set(alias.TargetKeyId, name);
      }
    }
    const customerKeys: EncryptionKeyDto[] = [];
    for await (const page of paginateListKeys({ client: getKmsClient() }, {})) {
      for (const key of page.Keys ?? []) {
        if (!key.KeyId) continue;
        const { KeyMetadata: metadata } = await getKmsClient().send(
          new DescribeKeyCommand({ KeyId: key.KeyId }),
        );
        if (!isUsableCustomerKey(metadata)) continue;
        customerKeys.push({
          keyId: metadata.Arn ?? key.KeyArn ?? key.KeyId,
          alias: aliasesByKeyId.get(key.KeyId) ?? null,
          keyArn: metadata.Arn ?? key.KeyArn ?? null,
          isDefault: false,
        });
      }
    }
    const defaultKey: EncryptionKeyDto = {
      keyId: null,
      alias: DEFAULT_KEY_ALIAS,
      keyArn: defaultKeyArn,
      isDefault: true,
    };
    return [defaultKey, ...customerKeys];
  }

  async function listDatabases(type: DatabaseType): Promise<DatabaseDto[]> {
    const databases: DatabaseDto[] = [];
    if (type === 'rds') {
      for await (const page of paginateDescribeDBInstances({ client: getRdsClient() }, {})) {
        databases.push(
          ...(page.DBInstances ?? [])
            .filter((instance) => !NOT_RDS_ENGINES.has(instance.Engine ?? ''))
            .map((instance) => toInstanceDatabase(instance, emulatorHost)),
        );
      }
      return databases;
    }
    // The emulator answers every engine, whatever the filter says
    for await (const page of paginateDescribeDBClusters({ client: getRdsClient() }, {})) {
      databases.push(
        ...(page.DBClusters ?? [])
          .filter((cluster) => cluster.Engine === DOCUMENTDB_ENGINE)
          .map((cluster) => toClusterDatabase(cluster, emulatorHost)),
      );
    }
    return databases;
  }

  return { listEncryptionKeys, listDatabases };
}

export type LookupsService = ReturnType<typeof createLookupsService>;
