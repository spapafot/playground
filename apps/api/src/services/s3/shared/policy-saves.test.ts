import { GetBucketPolicyCommand, PutBucketPolicyCommand, S3Client } from '@aws-sdk/client-s3';
import {
  GetAccessGrantsInstanceResourcePolicyCommand,
  GetAccessPointPolicyCommand,
  GetAccessPointPolicyStatusCommand,
  PutAccessGrantsInstanceResourcePolicyCommand,
  PutAccessPointPolicyCommand,
  S3ControlClient,
} from '@aws-sdk/client-s3-control';
import {
  GetFileSystemPolicyCommand,
  PutFileSystemPolicyCommand,
  S3FilesClient,
} from '@aws-sdk/client-s3files';
import {
  GetTableBucketPolicyCommand,
  GetTablePolicyCommand,
  PutTableBucketPolicyCommand,
  PutTablePolicyCommand,
  S3TablesClient,
} from '@aws-sdk/client-s3tables';
import {
  GetVectorBucketPolicyCommand,
  PutVectorBucketPolicyCommand,
  S3VectorsClient,
} from '@aws-sdk/client-s3vectors';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createAccessGrantsRoutes } from '../access-grants/routes.js';
import { createAccessPointsRoutes } from '../access-points/routes.js';
import { createDirectoryBucketsRoutes } from '../directory-buckets/routes.js';
import { createFileSystemsRoutes } from '../file-systems/routes.js';
import { createTableBucketsRoutes } from '../table-buckets/routes.js';
import { createVectorBucketsRoutes } from '../vector-buckets/routes.js';
import { callRoute, createTestAreaContext, withApiErrors } from './area-test-context.js';
import type { S3AreaRoutes } from './s3-area-context.js';

const s3Mock = mockClient(S3Client);
const controlMock = mockClient(S3ControlClient);
const filesMock = mockClient(S3FilesClient);
const tablesMock = mockClient(S3TablesClient);
const vectorsMock = mockClient(S3VectorsClient);

const OPENED = policyOf('Opened');
const CHANGED = policyOf('ChangedElsewhere');
const EDITED = policyOf('Edited');

interface PolicySave {
  resource: string;
  createRoutes: S3AreaRoutes;
  path: string;
  /** Answers the policy to the read that comes before the save. */
  store: (policy: string) => void;
  putCount: () => number;
}

const SAVES: PolicySave[] = [
  {
    resource: 'an access grants instance',
    createRoutes: createAccessGrantsRoutes,
    path: '/access-grants/instance/policy',
    store: (policy) =>
      controlMock.on(GetAccessGrantsInstanceResourcePolicyCommand).resolves({ Policy: policy }),
    putCount: () => controlMock.commandCalls(PutAccessGrantsInstanceResourcePolicyCommand).length,
  },
  {
    resource: 'an access point',
    createRoutes: createAccessPointsRoutes,
    path: '/access-points/demo/policy',
    store: (policy) =>
      controlMock
        .on(GetAccessPointPolicyCommand)
        .resolves({ Policy: policy })
        .on(GetAccessPointPolicyStatusCommand)
        .resolves({ PolicyStatus: { IsPublic: false } }),
    putCount: () => controlMock.commandCalls(PutAccessPointPolicyCommand).length,
  },
  {
    resource: 'a directory bucket',
    createRoutes: createDirectoryBucketsRoutes,
    path: '/directory-buckets/demo--use1-az4--x-s3/policy',
    store: (policy) => s3Mock.on(GetBucketPolicyCommand).resolves({ Policy: policy }),
    putCount: () => s3Mock.commandCalls(PutBucketPolicyCommand).length,
  },
  {
    resource: 'a file system',
    createRoutes: createFileSystemsRoutes,
    path: '/file-systems/fs-11111111111111111/policy',
    store: (policy) => filesMock.on(GetFileSystemPolicyCommand).resolves({ policy }),
    putCount: () => filesMock.commandCalls(PutFileSystemPolicyCommand).length,
  },
  {
    resource: 'a table bucket',
    createRoutes: createTableBucketsRoutes,
    path: '/table-buckets/demo/policy',
    store: (policy) =>
      tablesMock.on(GetTableBucketPolicyCommand).resolves({ resourcePolicy: policy }),
    putCount: () => tablesMock.commandCalls(PutTableBucketPolicyCommand).length,
  },
  {
    resource: 'a table',
    createRoutes: createTableBucketsRoutes,
    path: '/table-buckets/demo/tables/sales/orders/policy',
    store: (policy) => tablesMock.on(GetTablePolicyCommand).resolves({ resourcePolicy: policy }),
    putCount: () => tablesMock.commandCalls(PutTablePolicyCommand).length,
  },
  {
    resource: 'a vector bucket',
    createRoutes: createVectorBucketsRoutes,
    path: '/vector-buckets/demo/policy',
    store: (policy) => vectorsMock.on(GetVectorBucketPolicyCommand).resolves({ policy }),
    putCount: () => vectorsMock.commandCalls(PutVectorBucketPolicyCommand).length,
  },
];

function policyOf(sid: string): string {
  return JSON.stringify({ Version: '2012-10-17', Statement: [{ Sid: sid, Effect: 'Deny' }] });
}

describe.each(SAVES)(
  'Saving the policy of $resource',
  ({ createRoutes, path, store, putCount }) => {
    function save(body: { policy: string; loaded?: string | null }) {
      return callRoute(withApiErrors(createRoutes(createTestAreaContext())), path, 'PUT', body);
    }

    beforeEach(() => {
      s3Mock.reset();
      s3Mock.onAnyCommand().resolves({});
      controlMock.reset();
      controlMock.onAnyCommand().resolves({});
      filesMock.reset();
      filesMock.onAnyCommand().resolves({});
      tablesMock.reset();
      tablesMock.onAnyCommand().resolves({});
      vectorsMock.reset();
      vectorsMock.onAnyCommand().resolves({});
    });

    it('should refuse a policy that was built from an older one', async () => {
      store(CHANGED);

      const response = await save({ policy: EDITED, loaded: OPENED });

      expect(response).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      expect(putCount()).toBe(0);
    });

    it('should refuse a new policy when one was added since', async () => {
      store(CHANGED);

      const response = await save({ policy: EDITED, loaded: null });

      expect(response.status).toBe(409);
      expect(putCount()).toBe(0);
    });

    it('should store the policy when only the layout of the stored one differs', async () => {
      store(JSON.stringify(JSON.parse(OPENED), null, 2));

      const response = await save({ policy: EDITED, loaded: OPENED });

      expect(response.status).toBe(204);
      expect(putCount()).toBe(1);
    });

    it('should store the policy of a request that names no older one', async () => {
      store(CHANGED);

      const response = await save({ policy: EDITED });

      expect(response.status).toBe(204);
      expect(putCount()).toBe(1);
    });
  },
);
