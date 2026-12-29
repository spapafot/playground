import { describe, expect, it } from 'vitest';

import { LOG_FIELDS, toLogFormat, TRANSIT_GATEWAY_LOG_FIELDS } from './flow-log-fields';
import {
  createFlowLogDraft,
  type FlowLogDraft,
  toCreateFlowLogInput,
  validateFlowLog,
} from './flow-log-form';
import { bucketNameOf, formatInterval, roleNameOf } from './flow-log-format';

const NAME_AND_TAGS = { name: 'all', tags: [] };

function draft(overrides: Partial<FlowLogDraft> = {}): FlowLogDraft {
  return { ...createFlowLogDraft('flow-logs-role'), logGroupName: '/vpc/flow', ...overrides };
}

describe('validateFlowLog', () => {
  it('should ask for the log group and the role', () => {
    expect(
      validateFlowLog(draft({ logGroupName: ' ', role: { mode: 'existing', roleArn: null } })),
    ).toEqual({
      logGroupName: 'Choose a log group or enter a name.',
      role: 'Choose a service role.',
      fields: undefined,
    });
  });

  it('should refuse a log group name with other characters', () => {
    expect(validateFlowLog(draft({ logGroupName: 'my group' })).logGroupName).toMatch(/^Use up to/);
    expect(validateFlowLog(draft({ logGroupName: '/aws/vpc_1.a-b#c' })).logGroupName).toBe(
      undefined,
    );
  });

  it('should check the bucket and not the role for an S3 destination', () => {
    const s3 = { destinationType: 's3' as const, role: { mode: 'new' as const, roleName: '' } };

    expect(validateFlowLog(draft(s3)).bucketArn).toMatch(/^Choose an S3 bucket/);
    expect(validateFlowLog(draft({ ...s3, bucketArn: 'my-bucket' })).bucketArn).toMatch(/^Enter/);
    expect(
      Object.values(validateFlowLog(draft({ ...s3, bucketArn: 'arn:aws:s3:::logs/app/' }))),
    ).toEqual([undefined, undefined]);
  });

  it('should ask for a field only for a custom format', () => {
    expect(validateFlowLog(draft({ fields: [] })).fields).toBeUndefined();
    expect(validateFlowLog(draft({ fields: [], isCustomFormat: true })).fields).toBe(
      'Choose at least one field.',
    );
  });
});

describe('toCreateFlowLogInput', () => {
  it('should send the new role and leave the default format out', () => {
    expect(toCreateFlowLogInput(draft(), ['vpc-0a'], NAME_AND_TAGS)).toEqual({
      ...NAME_AND_TAGS,
      resourceIds: ['vpc-0a'],
      trafficType: 'ALL',
      maxAggregationInterval: 600,
      destination: {
        type: 'cloud-watch-logs',
        logGroupName: '/vpc/flow',
        role: { newRoleName: 'flow-logs-role' },
      },
      logFormat: undefined,
    });
  });

  it('should send the file format and the fields of a custom format in the chosen order', () => {
    const custom = draft({
      destinationType: 's3',
      bucketArn: ' arn:aws:s3:::logs ',
      fileFormat: 'parquet',
      isCustomFormat: true,
      fields: ['action', 'vpc-id'],
    });

    expect(toCreateFlowLogInput(custom, ['subnet-0a'], NAME_AND_TAGS)).toMatchObject({
      destination: { type: 's3', bucketArn: 'arn:aws:s3:::logs', fileFormat: 'parquet' },
      logFormat: '${action} ${vpc-id}',
    });
  });
});

describe('toCreateFlowLogInput for a transit gateway', () => {
  it('should send its default fields and no traffic type', () => {
    const input = toCreateFlowLogInput(
      { ...createFlowLogDraft('flow-logs-role', true), logGroupName: '/tgw' },
      ['tgw-0a'],
      NAME_AND_TAGS,
    );

    expect(input).toMatchObject({ resourceIds: ['tgw-0a'], maxAggregationInterval: 60 });
    expect(input.trafficType).toBeUndefined();
    expect(input.logFormat).toBe(toLogFormat(TRANSIT_GATEWAY_LOG_FIELDS));
    expect(input.logFormat).toMatch(
      /^\$\{version\} \$\{resource-type\} \$\{account-id\} \$\{tgw-id\}/,
    );
  });
});

describe('flow log texts', () => {
  it('should write every field once in the format', () => {
    expect(new Set(LOG_FIELDS).size).toBe(LOG_FIELDS.length);
    expect(toLogFormat(['version'])).toBe('${version}');
  });

  it('should read names from ARNs and write intervals in minutes', () => {
    expect(bucketNameOf('arn:aws:s3:::logs/app/')).toBe('logs');
    expect(roleNameOf('arn:aws:iam::000000000000:role/service-role/flow')).toBe('flow');
    expect([60, 600, null].map(formatInterval)).toEqual(['1 minute', '10 minutes', '-']);
  });
});
