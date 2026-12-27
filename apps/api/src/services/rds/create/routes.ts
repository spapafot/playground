import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { RdsAreaRoutes } from '../rds-context.js';
import { SERVED_ENGINES } from '../shared/rds-dtos.js';
import {
  getClusterSnapshotSource,
  getInstanceSnapshotSource,
  getValidModifications,
  listCertificateOptions,
  listClusterParameterGroupOptions,
  listKmsKeyOptions,
  listOptionGroupOptions,
  listParameterGroupOptions,
  listStorageOptions,
  listSubnetGroupOptions,
} from './create-options-service.js';
import {
  createDbCluster,
  createDbInstance,
  createReadReplica,
  migrateInstanceSnapshot,
  modifyDbCluster,
  modifyDbInstance,
  restoreClusterFromSnapshot,
  restoreClusterToPointInTime,
  restoreInstanceFromSnapshot,
  restoreInstanceToPointInTime,
} from './create-service.js';

const MAX_IDENTIFIER_LENGTH = 63;
// RDS identifiers: a letter first, then letters, digits and single hyphens, no trailing hyphen
const IDENTIFIER_PATTERN = /^[A-Za-z](?:-?[A-Za-z0-9])*$/;
const MAX_USERNAME_LENGTH = 16;
const USERNAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const MAX_TAGS = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_STORAGE_GIB = 65536;
const MAX_IOPS = 256000;
const MAX_THROUGHPUT = 4000;
const MAX_PORT = 65535;
const MIN_PORT = 1150;
const MAX_RETENTION_DAYS = 35;
const MAX_PROMOTION_TIER = 15;
const MAX_ACU = 256;
// "hh24:mi-hh24:mi" and "ddd:hh24:mi-ddd:hh24:mi"
const BACKUP_WINDOW_PATTERN = /^\d{2}:\d{2}-\d{2}:\d{2}$/;
const MAINTENANCE_WINDOW_PATTERN = /^[a-z]{3}:\d{2}:\d{2}-[a-z]{3}:\d{2}:\d{2}$/;
const AURORA_ENGINES = ['aurora-mysql', 'aurora-postgresql'] as const;
const AURORA_STORAGE_TYPES = ['aurora', 'aurora-iopt1'] as const;

const identifier = z
  .string()
  .min(1)
  .max(MAX_IDENTIFIER_LENGTH)
  .regex(IDENTIFIER_PATTERN, 'Use letters, digits and single hyphens, starting with a letter')
  // RDS stores identifiers in lowercase
  .transform((value) => value.toLowerCase());

const idParamSchema = z.object({ id: z.string().min(1) });

const tagsSchema = z
  .array(
    z.object({
      key: z.string().min(1).max(MAX_TAG_KEY_LENGTH),
      value: z.string().max(MAX_TAG_VALUE_LENGTH),
    }),
  )
  .max(MAX_TAGS);

const monitoringSchema = z.object({
  databaseInsightsMode: z.enum(['standard', 'advanced']).optional(),
  performanceInsights: z.boolean().optional(),
  performanceInsightsRetentionPeriod: z.number().int().positive().optional(),
  performanceInsightsKmsKeyId: z.string().min(1).optional(),
});

const credentialsFields = {
  masterUsername: z.string().min(1).max(MAX_USERNAME_LENGTH).regex(USERNAME_PATTERN).optional(),
  masterPassword: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH).optional(),
  manageMasterPassword: z.boolean().optional(),
  masterUserSecretKmsKeyId: z.string().min(1).optional(),
};

const backupFields = {
  backupRetentionPeriod: z.number().int().min(0).max(MAX_RETENTION_DAYS).optional(),
  preferredBackupWindow: z.string().regex(BACKUP_WINDOW_PATTERN).optional(),
};

const instanceSettingsFields = {
  instanceClass: z.string().startsWith('db.').optional(),
  availabilityZone: z.string().min(1).optional(),
  multiAZ: z.boolean().optional(),
  storageType: z.string().min(1).optional(),
  allocatedStorage: z.number().int().positive().max(MAX_STORAGE_GIB).optional(),
  iops: z.number().int().positive().max(MAX_IOPS).optional(),
  storageThroughput: z.number().int().positive().max(MAX_THROUGHPUT).optional(),
  maxAllocatedStorage: z.number().int().positive().max(MAX_STORAGE_GIB).optional(),
  subnetGroupName: z.string().min(1).optional(),
  publiclyAccessible: z.boolean().optional(),
  vpcSecurityGroupIds: z.array(z.string().min(1)).optional(),
  port: z.number().int().min(MIN_PORT).max(MAX_PORT).optional(),
  caCertificateIdentifier: z.string().min(1).optional(),
  iamDatabaseAuthentication: z.boolean().optional(),
  parameterGroupName: z.string().min(1).optional(),
  optionGroupName: z.string().min(1).optional(),
  logExports: z.array(z.string().min(1)).optional(),
  autoMinorVersionUpgrade: z.boolean().optional(),
  deletionProtection: z.boolean().optional(),
  copyTagsToSnapshot: z.boolean().optional(),
  tags: tagsSchema.optional(),
};

const createInstanceSchema = z.object({
  ...instanceSettingsFields,
  ...credentialsFields,
  ...backupFields,
  id: identifier,
  engine: z.enum(SERVED_ENGINES),
  engineVersion: z.string().min(1).optional(),
  clusterId: z.string().min(1).optional(),
  promotionTier: z.number().int().min(0).max(MAX_PROMOTION_TIER).optional(),
  databaseName: z
    .string()
    .min(1)
    .max(MAX_IDENTIFIER_LENGTH + 1)
    .optional(),
  storageEncrypted: z.boolean().optional(),
  kmsKeyId: z.string().min(1).optional(),
  preferredMaintenanceWindow: z.string().regex(MAINTENANCE_WINDOW_PATTERN).optional(),
  monitoring: monitoringSchema.optional(),
});

const CAPACITY_RANGE_MESSAGE = 'Minimum capacity must be less than or equal to maximum capacity';

const scalingSchema = z
  .object({
    minCapacity: z.number().min(0).max(MAX_ACU),
    maxCapacity: z.number().min(1).max(MAX_ACU),
  })
  .refine((scaling) => scaling.minCapacity <= scaling.maxCapacity, {
    message: CAPACITY_RANGE_MESSAGE,
  });

const clusterInstanceSchema = z.object({
  instanceClass: z.string().startsWith('db.'),
  availabilityZone: z.string().min(1).optional(),
  publiclyAccessible: z.boolean().optional(),
  parameterGroupName: z.string().min(1).optional(),
  promotionTier: z.number().int().min(0).max(MAX_PROMOTION_TIER).optional(),
  caCertificateIdentifier: z.string().min(1).optional(),
  autoMinorVersionUpgrade: z.boolean().optional(),
});

const clusterFields = {
  serverlessV2Scaling: scalingSchema.optional(),
  writer: clusterInstanceSchema,
  storageType: z.enum(AURORA_STORAGE_TYPES).optional(),
  subnetGroupName: z.string().min(1).optional(),
  vpcSecurityGroupIds: z.array(z.string().min(1)).optional(),
  port: z.number().int().min(MIN_PORT).max(MAX_PORT).optional(),
  iamDatabaseAuthentication: z.boolean().optional(),
  clusterParameterGroupName: z.string().min(1).optional(),
  copyTagsToSnapshot: z.boolean().optional(),
  logExports: z.array(z.string().min(1)).optional(),
  deletionProtection: z.boolean().optional(),
  tags: tagsSchema.optional(),
  ...backupFields,
};

const createClusterSchema = z.object({
  ...clusterFields,
  ...credentialsFields,
  id: identifier,
  engine: z.enum(AURORA_ENGINES),
  engineVersion: z.string().min(1).optional(),
  createReplica: z.boolean().optional(),
  enableHttpEndpoint: z.boolean().optional(),
  databaseName: z
    .string()
    .min(1)
    .max(MAX_IDENTIFIER_LENGTH + 1)
    .optional(),
  storageEncrypted: z.boolean().optional(),
  kmsKeyId: z.string().min(1).optional(),
  preferredMaintenanceWindow: z.string().regex(MAINTENANCE_WINDOW_PATTERN).optional(),
  monitoring: monitoringSchema.optional(),
});

const logExportsChangeSchema = z.object({
  enable: z.array(z.string().min(1)),
  disable: z.array(z.string().min(1)),
});

const modifyScalingSchema = z
  .object({
    minCapacity: z.number().min(0).max(MAX_ACU).optional(),
    maxCapacity: z.number().min(1).max(MAX_ACU).optional(),
  })
  .refine(({ minCapacity = 0, maxCapacity = MAX_ACU }) => minCapacity <= maxCapacity, {
    message: CAPACITY_RANGE_MESSAGE,
  });

const loadedCommonFields = {
  vpcSecurityGroupIds: z.array(z.string()).optional(),
  monitoring: z
    .object({
      databaseInsightsMode: z.string().nullable(),
      performanceInsightsEnabled: z.boolean(),
      performanceInsightsRetentionPeriod: z.number().nullable(),
    })
    .optional(),
  hasBackups: z.boolean().optional(),
  hasManagedPassword: z.boolean().optional(),
};

const loadedInstanceSchema = z.object({
  ...loadedCommonFields,
  storage: z
    .object({
      storageType: z.string().nullable(),
      allocatedStorage: z.number().nullable(),
      iops: z.number().nullable(),
      storageThroughput: z.number().nullable(),
      maxAllocatedStorage: z.number().nullable(),
    })
    .optional(),
});

const loadedClusterSchema = z.object({
  ...loadedCommonFields,
  capacity: z
    .object({ minCapacity: z.number().nullable(), maxCapacity: z.number().nullable() })
    .nullish(),
});

const modifyCommonFields = {
  applyImmediately: z.boolean(),
  newId: identifier.optional(),
  engineVersion: z.string().min(1).optional(),
  masterPassword: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH).optional(),
  manageMasterPassword: z.boolean().optional(),
  masterUserSecretKmsKeyId: z.string().min(1).optional(),
  vpcSecurityGroupIds: z.array(z.string().min(1)).min(1).optional(),
  port: z.number().int().min(MIN_PORT).max(MAX_PORT).optional(),
  iamDatabaseAuthentication: z.boolean().optional(),
  copyTagsToSnapshot: z.boolean().optional(),
  logExports: logExportsChangeSchema.optional(),
  preferredMaintenanceWindow: z.string().regex(MAINTENANCE_WINDOW_PATTERN).optional(),
  deletionProtection: z.boolean().optional(),
  monitoring: monitoringSchema.optional(),
  ...backupFields,
};

const modifyInstanceSchema = z.object({
  ...modifyCommonFields,
  loaded: loadedInstanceSchema.optional(),
  instanceClass: z.string().startsWith('db.').optional(),
  multiAZ: z.boolean().optional(),
  storageType: z.string().min(1).optional(),
  allocatedStorage: z.number().int().positive().max(MAX_STORAGE_GIB).optional(),
  iops: z.number().int().positive().max(MAX_IOPS).optional(),
  storageThroughput: z.number().int().positive().max(MAX_THROUGHPUT).optional(),
  maxAllocatedStorage: z.number().int().positive().max(MAX_STORAGE_GIB).optional(),
  subnetGroupName: z.string().min(1).optional(),
  publiclyAccessible: z.boolean().optional(),
  caCertificateIdentifier: z.string().min(1).optional(),
  parameterGroupName: z.string().min(1).optional(),
  optionGroupName: z.string().min(1).optional(),
  autoMinorVersionUpgrade: z.boolean().optional(),
});

const modifyClusterSchema = z.object({
  ...modifyCommonFields,
  loaded: loadedClusterSchema.optional(),
  storageType: z.enum(AURORA_STORAGE_TYPES).optional(),
  serverlessV2Scaling: modifyScalingSchema.optional(),
  enableHttpEndpoint: z.boolean().optional(),
  clusterParameterGroupName: z.string().min(1).optional(),
});

const readReplicaSchema = z.object({
  ...instanceSettingsFields,
  id: identifier,
  monitoring: monitoringSchema.optional(),
});

const restoreTimeField = { restoreTime: z.iso.datetime({ offset: true }).optional() };

const restoreInstanceSchema = z.object({
  ...instanceSettingsFields,
  ...backupFields,
  ...restoreTimeField,
  id: identifier,
});

const restoreClusterSchema = z.object({
  ...clusterFields,
  ...restoreTimeField,
  id: identifier,
});

const migrateSnapshotSchema = z.object({
  ...clusterFields,
  id: identifier,
  engineVersion: z.string().min(1),
  /** Left out, the cluster keeps the encryption of the snapshot. */
  kmsKeyId: z.string().min(1).optional(),
});

const familyQuerySchema = z.object({ family: z.string().min(1) });

const optionGroupsQuerySchema = z.object({
  engine: z.enum(SERVED_ENGINES),
  majorVersion: z.string().min(1),
});

const storageOptionsQuerySchema = z.object({
  engine: z.enum(SERVED_ENGINES),
  engineVersion: z.string().min(1).optional(),
  instanceClass: z.string().startsWith('db.'),
});

/**
 * Create database, Modify, Create read replica, Add reader and the restores, plus the pickers
 * their forms need under /create-options (the groups area owns /subnet-groups and the others).
 */
export const createCreateRoutes: RdsAreaRoutes = (context) => {
  const routes = new Hono();

  routes.post('/db-instances', validate('json', createInstanceSchema), async (c) =>
    c.json({ instance: await createDbInstance(context, c.req.valid('json')) }, 201),
  );

  routes.post('/db-clusters', validate('json', createClusterSchema), async (c) =>
    c.json(await createDbCluster(context, c.req.valid('json')), 201),
  );

  routes.patch(
    '/db-instances/:id',
    validate('param', idParamSchema),
    validate('json', modifyInstanceSchema),
    async (c) =>
      c.json({
        instance: await modifyDbInstance(context, c.req.valid('param').id, c.req.valid('json')),
      }),
  );

  routes.patch(
    '/db-clusters/:id',
    validate('param', idParamSchema),
    validate('json', modifyClusterSchema),
    async (c) =>
      c.json({
        cluster: await modifyDbCluster(context, c.req.valid('param').id, c.req.valid('json')),
      }),
  );

  routes.get('/db-instances/:id/valid-modifications', async (c) =>
    c.json({ storage: await getValidModifications(context, c.req.param('id')) }),
  );

  routes.post('/db-instances/:id/read-replicas', validate('json', readReplicaSchema), async (c) =>
    c.json(
      { instance: await createReadReplica(context, c.req.param('id'), c.req.valid('json')) },
      201,
    ),
  );

  routes.post(
    '/db-instances/:id/restore-point-in-time',
    validate('json', restoreInstanceSchema),
    async (c) =>
      c.json(
        {
          instance: await restoreInstanceToPointInTime(
            context,
            c.req.param('id'),
            c.req.valid('json'),
          ),
        },
        201,
      ),
  );

  routes.post(
    '/db-clusters/:id/restore-point-in-time',
    validate('json', restoreClusterSchema),
    async (c) =>
      c.json(
        await restoreClusterToPointInTime(context, c.req.param('id'), c.req.valid('json')),
        201,
      ),
  );

  routes.post('/db-snapshots/:id/restore', validate('json', restoreInstanceSchema), async (c) =>
    c.json(
      {
        instance: await restoreInstanceFromSnapshot(
          context,
          c.req.param('id'),
          c.req.valid('json'),
        ),
      },
      201,
    ),
  );

  routes.post('/db-snapshots/:id/migrate', validate('json', migrateSnapshotSchema), async (c) =>
    c.json(await migrateInstanceSnapshot(context, c.req.param('id'), c.req.valid('json')), 201),
  );

  routes.post(
    '/db-cluster-snapshots/:id/restore',
    validate('json', restoreClusterSchema),
    async (c) =>
      c.json(
        await restoreClusterFromSnapshot(context, c.req.param('id'), c.req.valid('json')),
        201,
      ),
  );

  routes.get('/create-options/subnet-groups', async (c) =>
    c.json({ subnetGroups: await listSubnetGroupOptions(context) }),
  );

  routes.get('/create-options/parameter-groups', validate('query', familyQuerySchema), async (c) =>
    c.json({
      parameterGroups: await listParameterGroupOptions(context, c.req.valid('query').family),
    }),
  );

  routes.get(
    '/create-options/cluster-parameter-groups',
    validate('query', familyQuerySchema),
    async (c) =>
      c.json({
        parameterGroups: await listClusterParameterGroupOptions(
          context,
          c.req.valid('query').family,
        ),
      }),
  );

  routes.get(
    '/create-options/option-groups',
    validate('query', optionGroupsQuerySchema),
    async (c) => {
      const { engine, majorVersion } = c.req.valid('query');
      // Aurora clusters take no option group; DescribeOptionGroups refuses their engine names
      if (engine.startsWith('aurora')) return c.json({ optionGroups: [] });
      return c.json({ optionGroups: await listOptionGroupOptions(context, engine, majorVersion) });
    },
  );

  routes.get('/create-options/kms-keys', async (c) =>
    c.json({ keys: await listKmsKeyOptions(context) }),
  );

  routes.get('/create-options/certificates', async (c) =>
    c.json({ certificates: await listCertificateOptions(context) }),
  );

  routes.get(
    '/create-options/storage-options',
    validate('query', storageOptionsQuerySchema),
    async (c) => {
      const { engine, engineVersion, instanceClass } = c.req.valid('query');
      return c.json({
        storageOptions: await listStorageOptions(context, engine, engineVersion, instanceClass),
      });
    },
  );

  routes.get('/create-options/db-snapshots/:id', async (c) =>
    c.json({ snapshot: await getInstanceSnapshotSource(context, c.req.param('id')) }),
  );

  routes.get('/create-options/db-cluster-snapshots/:id', async (c) =>
    c.json({ snapshot: await getClusterSnapshotSource(context, c.req.param('id')) }),
  );

  return routes;
};
