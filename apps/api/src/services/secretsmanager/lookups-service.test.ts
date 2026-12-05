import {
  DescribeKeyCommand,
  KMSClient,
  ListAliasesCommand,
  ListKeysCommand,
} from '@aws-sdk/client-kms';
import {
  DescribeDBClustersCommand,
  DescribeDBInstancesCommand,
  RDSClient,
} from '@aws-sdk/client-rds';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createLookupsService, dialableHost } from './lookups-service.js';

const kmsMock = mockClient(KMSClient);
const rdsMock = mockClient(RDSClient);
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/customer';
const lookups = createLookupsService({
  getKmsClient: () => new KMSClient({ region: 'us-east-1' }),
  getRdsClient: () => new RDSClient({ region: 'us-east-1' }),
  emulatorHost: '127.0.0.1',
});

beforeEach(() => {
  kmsMock.reset();
  rdsMock.reset();
});

describe('dialableHost', () => {
  it('should replace a wildcard address with the emulator host', () => {
    expect(dialableHost('0.0.0.0', '127.0.0.1')).toBe('127.0.0.1');
    expect(dialableHost('db.example', '127.0.0.1')).toBe('db.example');
    expect(dialableHost(undefined, '127.0.0.1')).toBeNull();
  });
});

describe('listEncryptionKeys', () => {
  it('should list the default key first, then enabled symmetric customer keys only', async () => {
    // Arrange
    kmsMock.on(ListAliasesCommand).resolves({
      Aliases: [
        {
          AliasName: 'alias/aws/secretsmanager',
          AliasArn: 'arn:alias/aws/secretsmanager',
          TargetKeyId: 'aws-key',
        },
        { AliasName: 'alias/app', TargetKeyId: 'customer' },
      ],
    });
    kmsMock.on(ListKeysCommand).resolves({
      Keys: [{ KeyId: 'aws-key' }, { KeyId: 'customer', KeyArn: KEY_ARN }, { KeyId: 'disabled' }],
    });
    kmsMock.on(DescribeKeyCommand, { KeyId: 'aws-key' }).resolves({
      KeyMetadata: { KeyId: 'aws-key', KeyManager: 'AWS', KeyState: 'Enabled' },
    });
    kmsMock.on(DescribeKeyCommand, { KeyId: 'customer' }).resolves({
      KeyMetadata: {
        KeyId: 'customer',
        Arn: KEY_ARN,
        KeyManager: 'CUSTOMER',
        KeyState: 'Enabled',
        KeyUsage: 'ENCRYPT_DECRYPT',
        KeySpec: 'SYMMETRIC_DEFAULT',
      },
    });
    kmsMock.on(DescribeKeyCommand, { KeyId: 'disabled' }).resolves({
      KeyMetadata: { KeyId: 'disabled', KeyManager: 'CUSTOMER', KeyState: 'Disabled' },
    });

    // Act
    const keys = await lookups.listEncryptionKeys();

    // Assert
    expect(keys).toEqual([
      {
        keyId: null,
        alias: 'aws/secretsmanager',
        keyArn: 'arn:alias/aws/secretsmanager',
        isDefault: true,
      },
      { keyId: KEY_ARN, alias: 'app', keyArn: KEY_ARN, isDefault: false },
    ]);
  });
});

describe('listDatabases', () => {
  it('should list RDS instances without DocumentDB or Neptune ones', async () => {
    // Arrange
    rdsMock.on(DescribeDBInstancesCommand).resolves({
      DBInstances: [
        {
          DBInstanceIdentifier: 'pg',
          Engine: 'postgres',
          DBInstanceStatus: 'available',
          Endpoint: { Address: '0.0.0.0', Port: 9301 },
          DBName: 'app',
        },
        { DBInstanceIdentifier: 'doc-1', Engine: 'docdb' },
        { DBInstanceIdentifier: 'graph', Engine: 'neptune' },
      ],
    });

    // Act
    const databases = await lookups.listDatabases('rds');

    // Assert
    expect(databases).toEqual([
      {
        identifier: 'pg',
        engine: 'postgres',
        status: 'available',
        createdDate: null,
        host: '127.0.0.1',
        port: 9301,
        dbName: 'app',
      },
    ]);
  });

  it('should list only docdb clusters for DocumentDB', async () => {
    // Arrange
    rdsMock.on(DescribeDBClustersCommand).resolves({
      DBClusters: [
        { DBClusterIdentifier: 'docs', Engine: 'docdb', Status: 'available', Port: 27017 },
        { DBClusterIdentifier: 'aurora', Engine: 'aurora-postgresql' },
      ],
    });

    // Act
    const databases = await lookups.listDatabases('docdb');

    // Assert
    expect(databases.map((database) => database.identifier)).toEqual(['docs']);
  });
});
