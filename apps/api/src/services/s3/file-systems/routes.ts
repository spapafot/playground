import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { policyBodySchema, tagMapSchema, tagsBodySchema } from '../shared/s3-area-common.js';
import type { S3AreaRoutes } from '../shared/s3-area-context.js';
import { createServiceRoleRoutes } from '../shared/service-roles.js';
import {
  createFileSystemAccessPoint,
  deleteFileSystemAccessPoint,
  getFileSystemAccessPoint,
  listFileSystemAccessPoints,
} from './file-system-access-points.js';
import {
  createFileSystem,
  deleteFileSystem,
  deleteFileSystemPolicy,
  getFileSystem,
  listFileSystems,
  putFileSystemPolicy,
  setFileSystemTags,
  setSynchronization,
} from './file-systems-service.js';
import {
  createMountTarget,
  deleteMountTarget,
  listMountTargets,
  setMountTargetSecurityGroups,
} from './mount-targets.js';

// S3 Files runs on Amazon EFS, whose principal assumes the file system's role
const S3_FILES_PRINCIPAL = 'elasticfilesystem.amazonaws.com';
const FILE_SYSTEM_PATH = '/file-systems/:id';
const MAX_POSIX_ID = 4_294_967_295;
const MAX_IMPORT_RULES = 10;
const MAX_IMPORT_SIZE = 52_673_613_135_872;
const MAX_EXPIRATION_DAYS = 365;

const prefixSchema = z.string().regex(/^(|.*\/)$/, 'The prefix must end with a slash');
const posixIdSchema = z.number().int().min(0).max(MAX_POSIX_ID);

const createFileSystemSchema = z.object({
  bucketName: z.string().min(1),
  prefix: prefixSchema.optional(),
  roleArn: z.string().min(1),
  subnetIds: z.array(z.string().min(1)),
  tags: tagMapSchema.optional(),
});

const synchronizationSchema = z.object({
  importRules: z
    .array(
      z.object({
        prefix: prefixSchema,
        trigger: z.enum(['ON_DIRECTORY_FIRST_ACCESS', 'ON_FILE_ACCESS']),
        sizeLessThan: z.number().int().min(0).max(MAX_IMPORT_SIZE),
      }),
    )
    .min(1)
    .max(MAX_IMPORT_RULES),
  expirationDays: z.number().int().min(1).max(MAX_EXPIRATION_DAYS),
  loaded: z.object({ version: z.number().nullable() }).nullable().optional(),
});

const createAccessPointSchema = z.object({
  posixUser: z
    .object({
      uid: posixIdSchema,
      gid: posixIdSchema,
      secondaryGids: z.array(posixIdSchema).optional(),
    })
    .optional(),
  rootDirectory: z
    .object({
      path: z.string().startsWith('/'),
      creation: z
        .object({
          ownerUid: posixIdSchema,
          ownerGid: posixIdSchema,
          permissions: z.string().regex(/^[0-7]{3,4}$/, 'Enter an octal number, such as 755'),
        })
        .optional(),
    })
    .optional(),
  tags: tagMapSchema.optional(),
});

const securityGroupIdsSchema = z.array(z.string().min(1));

const setSecurityGroupsSchema = z.object({
  securityGroupIds: securityGroupIdsSchema.min(1),
  /** The groups as the page last read them. */
  loaded: securityGroupIdsSchema.optional(),
});

const createMountTargetSchema = z.object({
  subnetId: z.string().min(1),
  securityGroupIds: securityGroupIdsSchema.optional(),
});

const createFileSystemRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get(
      '/file-systems',
      validate('query', z.object({ bucketName: z.string().min(1).optional() })),
      async (c) =>
        c.json({ fileSystems: await listFileSystems(context, c.req.valid('query').bucketName) }),
    )
    .post('/file-systems', validate('json', createFileSystemSchema), async (c) =>
      c.json(await createFileSystem(context, c.req.valid('json')), 201),
    )
    .get(FILE_SYSTEM_PATH, async (c) =>
      c.json({ fileSystem: await getFileSystem(context, c.req.param('id')) }),
    )
    .delete(FILE_SYSTEM_PATH, async (c) => {
      await deleteFileSystem(context, c.req.param('id'));
      return c.body(null, 204);
    })
    .put(`${FILE_SYSTEM_PATH}/policy`, validate('json', policyBodySchema), async (c) => {
      const { policy, loaded } = c.req.valid('json');
      await putFileSystemPolicy(context, c.req.param('id'), policy, loaded);
      return c.body(null, 204);
    })
    .delete(`${FILE_SYSTEM_PATH}/policy`, async (c) => {
      await deleteFileSystemPolicy(context, c.req.param('id'));
      return c.body(null, 204);
    })
    .put(
      `${FILE_SYSTEM_PATH}/synchronization`,
      validate('json', synchronizationSchema),
      async (c) => {
        const { loaded, ...synchronization } = c.req.valid('json');
        await setSynchronization(context, c.req.param('id'), synchronization, loaded);
        return c.body(null, 204);
      },
    )
    .put(`${FILE_SYSTEM_PATH}/tags`, validate('json', tagsBodySchema), async (c) => {
      await setFileSystemTags(context, c.req.param('id'), c.req.valid('json').tags);
      return c.body(null, 204);
    });

const createAttachmentRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get(`${FILE_SYSTEM_PATH}/access-points`, async (c) =>
      c.json({ accessPoints: await listFileSystemAccessPoints(context, c.req.param('id')) }),
    )
    .post(
      `${FILE_SYSTEM_PATH}/access-points`,
      validate('json', createAccessPointSchema),
      async (c) => {
        const id = c.req.param('id');
        const accessPoint = await createFileSystemAccessPoint(context, id, c.req.valid('json'));
        return c.json({ accessPoint }, 201);
      },
    )
    .get(`${FILE_SYSTEM_PATH}/access-points/:accessPointId`, async (c) => {
      const { id, accessPointId } = c.req.param();
      return c.json({ accessPoint: await getFileSystemAccessPoint(context, id, accessPointId) });
    })
    .put(
      `${FILE_SYSTEM_PATH}/access-points/:accessPointId/tags`,
      validate('json', tagsBodySchema),
      async (c) => {
        const { id, accessPointId } = c.req.param();
        // Checks that the access point belongs to this file system
        await getFileSystemAccessPoint(context, id, accessPointId);
        await setFileSystemTags(context, accessPointId, c.req.valid('json').tags);
        return c.body(null, 204);
      },
    )
    .delete(`${FILE_SYSTEM_PATH}/access-points/:accessPointId`, async (c) => {
      await deleteFileSystemAccessPoint(context, c.req.param('accessPointId'));
      return c.body(null, 204);
    })
    .get(`${FILE_SYSTEM_PATH}/mount-targets`, async (c) =>
      c.json({ mountTargets: await listMountTargets(context, c.req.param('id')) }),
    )
    .post(
      `${FILE_SYSTEM_PATH}/mount-targets`,
      validate('json', createMountTargetSchema),
      async (c) => {
        const id = c.req.param('id');
        const mountTarget = await createMountTarget(context, id, c.req.valid('json'));
        return c.json({ mountTarget }, 201);
      },
    )
    .put(
      `${FILE_SYSTEM_PATH}/mount-targets/:mountTargetId/security-groups`,
      validate('json', setSecurityGroupsSchema),
      async (c) => {
        const { mountTargetId } = c.req.param();
        const { securityGroupIds, loaded } = c.req.valid('json');
        await setMountTargetSecurityGroups(context, mountTargetId, securityGroupIds, loaded);
        return c.body(null, 204);
      },
    )
    .delete(`${FILE_SYSTEM_PATH}/mount-targets/:mountTargetId`, async (c) => {
      await deleteMountTarget(context, c.req.param('mountTargetId'));
      return c.body(null, 204);
    });

export const createFileSystemsRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .route('/', createFileSystemRoutes(context))
    .route('/', createAttachmentRoutes(context))
    // Not under /file-systems, where "service-roles" would read as an ID
    .route(
      '/files',
      createServiceRoleRoutes(context, {
        servicePrincipals: [S3_FILES_PRINCIPAL],
        purpose: 'Amazon S3 Files',
      }),
    );
