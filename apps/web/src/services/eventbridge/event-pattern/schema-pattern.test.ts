import { describe, expect, it } from 'vitest';

import type { SchemaDetail } from '../schema-registry/schema-types';
import { buildSchemaPattern, defaultConditions, schemaProperties } from './schema-pattern';

function createSchema(changes: Partial<SchemaDetail>): SchemaDetail {
  return {
    name: 'orders@OrderPlaced',
    registryName: 'orders',
    arn: null,
    description: null,
    type: 'OpenApi3',
    version: '1',
    versionCreatedAt: null,
    modifiedAt: null,
    content: '{}',
    versions: [],
    tags: {},
    ...changes,
  };
}

// The shape of a schema discovered from an event: the detail sits in an event model
const discovered = createSchema({
  content: JSON.stringify({
    info: { title: 'Event' },
    components: {
      schemas: {
        Event: {
          type: 'object',
          properties: {
            source: { type: 'string' },
            detail: { $ref: '#/components/schemas/Detail' },
          },
        },
        Customer: { type: 'object', properties: { id: { type: 'string' } } },
        Detail: {
          type: 'object',
          properties: {
            customer: { $ref: '#/components/schemas/Customer' },
            total: { type: 'number' },
            paid: { type: 'boolean' },
            tags: { type: 'array', items: { type: 'string' } },
          },
        },
      },
    },
  }),
});

describe('schema patterns', () => {
  it('should offer the envelope and every leaf of the detail', () => {
    expect(schemaProperties(discovered)).toEqual([
      { path: 'source', type: 'string' },
      { path: 'detail-type', type: 'string' },
      { path: 'account', type: 'string' },
      { path: 'region', type: 'string' },
      { path: 'detail.customer.id', type: 'string' },
      { path: 'detail.total', type: 'number' },
      { path: 'detail.paid', type: 'boolean' },
      { path: 'detail.tags', type: 'string' },
    ]);
  });

  it('should read the detail of an AWS event schema from the model named after the event', () => {
    const awsSchema = createSchema({
      name: 'aws.ec2@StateChange',
      registryName: 'aws.events',
      content: JSON.stringify({
        info: { title: 'State Change published by aws.ec2' },
        components: { schemas: { StateChange: { properties: { state: { type: 'string' } } } } },
      }),
    });

    expect(schemaProperties(awsSchema).map(({ path }) => path)).toContain('detail.state');
    expect(defaultConditions(awsSchema)).toEqual([
      { property: 'source', value: 'aws.ec2' },
      { property: 'detail-type', value: 'State Change' },
    ]);
  });

  it('should nest the conditions, keep the types and join the values of one property', () => {
    const pattern = buildSchemaPattern(
      [
        { property: 'source', value: 'com.example.orders' },
        { property: 'detail.customer.id', value: 'c-1' },
        { property: 'detail.customer.id', value: 'c-2' },
        { property: 'detail.total', value: '42.5' },
        { property: 'detail.paid', value: 'true' },
        { property: 'detail.tags', value: '' },
      ],
      schemaProperties(discovered),
    );

    expect(JSON.parse(pattern)).toEqual({
      source: ['com.example.orders'],
      detail: { customer: { id: ['c-1', 'c-2'] }, total: [42.5], paid: [true] },
    });
  });
});
