import {
  DeleteBucketLifecycleCommand,
  GetBucketLifecycleConfigurationCommand,
  PutBucketLifecycleConfigurationCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  awsError,
  callRoute,
  createTestAreaContext,
  withApiErrors,
} from '../shared/area-test-context.js';
import { createDirectoryBucketsRoutes } from './routes.js';

const s3Mock = mockClient(S3Client);
const PATH = '/directory-buckets/demo--use1-az4--x-s3/lifecycle';
const RULE = {
  id: 'logs',
  isEnabled: true,
  prefix: 'logs/',
  objectSizeGreaterThan: null,
  objectSizeLessThan: null,
  expirationDays: 7,
  abortIncompleteUploadDays: null,
};

function routes() {
  return withApiErrors(createDirectoryBucketsRoutes(createTestAreaContext()));
}

describe('S3 directory bucket lifecycle routes', () => {
  beforeEach(() => {
    s3Mock.reset();
  });

  it('should answer no rules when the bucket has no lifecycle configuration', async () => {
    s3Mock
      .on(GetBucketLifecycleConfigurationCommand)
      .rejects(awsError('NoSuchLifecycleConfiguration', 404));

    const response = await callRoute(routes(), PATH);

    expect(response).toEqual({ status: 200, body: { rules: [] } });
  });

  it('should read prefix and size filters from a combined filter', async () => {
    s3Mock.on(GetBucketLifecycleConfigurationCommand).resolves({
      Rules: [
        {
          ID: 'sized',
          Status: 'Disabled',
          Filter: { And: { Prefix: 'x/', ObjectSizeGreaterThan: 10, ObjectSizeLessThan: 99 } },
          Expiration: { Days: 1 },
        },
      ],
    });

    const response = await callRoute(routes(), PATH);

    expect(response.body).toEqual({
      rules: [
        {
          id: 'sized',
          isEnabled: false,
          prefix: 'x/',
          objectSizeGreaterThan: 10,
          objectSizeLessThan: 99,
          expirationDays: 1,
          abortIncompleteUploadDays: null,
        },
      ],
    });
  });

  it('should send a single condition as it is and several inside And', async () => {
    s3Mock.on(PutBucketLifecycleConfigurationCommand).resolves({});

    const response = await callRoute(routes(), PATH, 'PUT', {
      rules: [
        RULE,
        { ...RULE, id: 'sized', objectSizeGreaterThan: 5, abortIncompleteUploadDays: null },
        { ...RULE, id: 'all', prefix: '', expirationDays: null, abortIncompleteUploadDays: 3 },
      ],
    });

    expect(response.status).toBe(204);
    const rules = s3Mock.commandCalls(PutBucketLifecycleConfigurationCommand)[0]?.args[0].input
      .LifecycleConfiguration?.Rules;
    expect(rules?.map((rule) => rule.Filter)).toEqual([
      { Prefix: 'logs/' },
      { And: { Prefix: 'logs/', ObjectSizeGreaterThan: 5 } },
      {},
    ]);
    expect(rules?.[2]).toMatchObject({
      Status: 'Enabled',
      AbortIncompleteMultipartUpload: { DaysAfterInitiation: 3 },
    });
  });

  describe('with the rules as the page last read them', () => {
    const STORED_LOGS = {
      ID: 'logs',
      Status: 'Enabled',
      Filter: { Prefix: 'logs/' },
      Expiration: { Days: 7 },
    } as const;
    /** Written with the older rule form, which the page can't make. */
    const STORED_ELSEWHERE = {
      ID: 'elsewhere',
      Status: 'Enabled',
      Prefix: 'tmp/',
      Expiration: { Days: 1 },
    } as const;

    function savedRules() {
      return s3Mock.commandCalls(PutBucketLifecycleConfigurationCommand)[0]?.args[0].input
        .LifecycleConfiguration?.Rules;
    }

    beforeEach(() => {
      s3Mock
        .on(GetBucketLifecycleConfigurationCommand)
        .resolves({ Rules: [STORED_LOGS, STORED_ELSEWHERE] });
      s3Mock.on(PutBucketLifecycleConfigurationCommand).resolves({});
    });

    it('should change one rule and keep one that was added since as it is stored', async () => {
      const response = await callRoute(routes(), PATH, 'PUT', {
        rules: [{ ...RULE, expirationDays: 30 }],
        loaded: [RULE],
      });

      expect(response.status).toBe(204);
      expect(savedRules()).toEqual([
        { ...STORED_LOGS, Expiration: { Days: 30 } },
        STORED_ELSEWHERE,
      ]);
    });

    it('should delete one rule and keep one that was added since', async () => {
      const response = await callRoute(routes(), PATH, 'PUT', { rules: [], loaded: [RULE] });

      expect(response.status).toBe(204);
      expect(savedRules()).toEqual([STORED_ELSEWHERE]);
    });

    it('should not bring back a rule that was deleted since', async () => {
      const deleted = { ...RULE, id: 'deleted' };

      const response = await callRoute(routes(), PATH, 'PUT', {
        rules: [{ ...RULE, isEnabled: false }, deleted],
        loaded: [RULE, deleted],
      });

      expect(response.status).toBe(204);
      expect(savedRules()?.map((rule) => rule.ID)).toEqual(['logs', 'elsewhere']);
    });

    it.each([
      [
        'a rule that was changed since',
        [{ ...RULE, isEnabled: false }],
        [{ ...RULE, expirationDays: 1 }],
        'ChangedSinceOpened',
      ],
      [
        'a new name for a rule that was changed since',
        [{ ...RULE, id: 'new' }],
        [{ ...RULE, expirationDays: 1 }],
        'ChangedSinceOpened',
      ],
      [
        'a rule that was deleted since',
        [{ ...RULE, id: 'gone', isEnabled: false }],
        [{ ...RULE, id: 'gone' }],
        'ChangedSinceOpened',
      ],
      [
        'a new rule with a name that was taken since',
        [RULE, { ...RULE, id: 'elsewhere' }],
        [RULE],
        'ConfigurationAlreadyExists',
      ],
    ])('should refuse %s', async (_label, rules, loaded, code) => {
      const response = await callRoute(routes(), PATH, 'PUT', { rules, loaded });

      expect(response).toMatchObject({ status: 409, body: { error: { code } } });
      expect(savedRules()).toBeUndefined();
    });
  });

  it('should delete the configuration when no rules are left', async () => {
    s3Mock.on(DeleteBucketLifecycleCommand).resolves({});

    const response = await callRoute(routes(), PATH, 'PUT', { rules: [] });

    expect(response.status).toBe(204);
    expect(s3Mock.commandCalls(DeleteBucketLifecycleCommand)).toHaveLength(1);
    expect(s3Mock.commandCalls(PutBucketLifecycleConfigurationCommand)).toHaveLength(0);
  });

  it.each([
    ['no action', [{ ...RULE, expirationDays: null }]],
    ['two rules with one name', [RULE, RULE]],
    [
      'a maximum size below the minimum',
      [{ ...RULE, objectSizeGreaterThan: 9, objectSizeLessThan: 9 }],
    ],
    [
      'aborting uploads by size',
      [{ ...RULE, abortIncompleteUploadDays: 1, objectSizeLessThan: 9 }],
    ],
    ['zero days', [{ ...RULE, expirationDays: 0 }]],
  ])('should refuse %s', async (_, rules) => {
    const response = await callRoute(routes(), PATH, 'PUT', { rules });

    expect(response).toMatchObject({ status: 400, body: { error: { code: 'VALIDATION_ERROR' } } });
  });
});
