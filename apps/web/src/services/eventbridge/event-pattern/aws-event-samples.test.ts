import { describe, expect, it } from 'vitest';

import type { SchemaDetail } from '../schema-registry/schema-types';
import {
  buildAwsPattern,
  buildAwsSampleEvent,
  buildExampleDetail,
  detailTypeOf,
} from './aws-event-samples';

const ENVELOPE = {
  id: 'e-1',
  accountId: '000000000000',
  region: 'us-east-1',
  time: '2026-12-18T08:00:00Z',
};

function createSchema(content: object): SchemaDetail {
  return {
    name: 'aws.s3@ObjectCreated',
    registryName: 'aws.events',
    arn: null,
    description: null,
    type: 'OpenApi3',
    version: '1',
    versionCreatedAt: null,
    modifiedAt: null,
    content: JSON.stringify(content),
    versions: [],
    tags: {},
  };
}

const objectCreated = createSchema({
  openapi: '3.0.0',
  info: { title: 'Object Created published by aws.s3', version: '1.0.0' },
  components: {
    schemas: {
      Bucket: { type: 'object', properties: { name: { type: 'string' } } },
      ObjectCreated: {
        type: 'object',
        properties: {
          bucket: { $ref: '#/components/schemas/Bucket' },
          size: { type: 'integer' },
          deleted: { type: 'boolean' },
          time: { type: 'string', format: 'date-time' },
          keys: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
});

describe('AWS event samples', () => {
  it('should read the detail type from the title of the schema', () => {
    expect(detailTypeOf(objectCreated)).toBe('Object Created');
  });

  it('should fall back to the event name when the title has another form', () => {
    expect(detailTypeOf(createSchema({ info: { title: 'Something else' } }))).toBe('ObjectCreated');
  });

  it('should give each property of the detail a value of its type, following references', () => {
    expect(buildExampleDetail(objectCreated)).toEqual({
      bucket: { name: 'string' },
      size: 0,
      deleted: false,
      time: '2026-01-01T00:00:00Z',
      keys: ['string'],
    });
  });

  it('should wrap the detail in the envelope of the event', () => {
    const event = JSON.parse(buildAwsSampleEvent(objectCreated, ENVELOPE)) as Record<
      string,
      unknown
    >;

    expect(event).toMatchObject({
      id: 'e-1',
      source: 'aws.s3',
      'detail-type': 'Object Created',
      account: '000000000000',
      detail: { size: 0 },
    });
  });

  it('should match a whole service or one of its events', () => {
    expect(JSON.parse(buildAwsPattern('aws.s3', null))).toEqual({ source: ['aws.s3'] });
    expect(JSON.parse(buildAwsPattern('aws.s3', 'Object Created'))).toEqual({
      source: ['aws.s3'],
      'detail-type': ['Object Created'],
    });
  });
});
