import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { editBody } from './edit-body.js';

const target = z
  .object({
    id: z.string().optional(),
    arn: z.string().startsWith('arn:'),
    role: z.string().optional(),
  })
  .refine(({ role }) => role !== undefined, { path: ['role'], message: 'Choose a role' });
const schema = editBody(
  {
    description: z.string().trim().max(5, 'Too long').optional(),
    targets: z.array(target).min(1, 'Add a target'),
    filters: z.array(z.string()).default([]),
  },
  z.object({
    description: z.string().optional(),
    targets: z.array(z.object({ id: z.string(), arn: z.string(), role: z.string().optional() })),
    filters: z.array(z.string()).optional(),
  }),
);
const STORED = { id: 'one', arn: 'arn:queue' };

function refusals(body: unknown): string[] {
  const result = schema.safeParse(body);
  return (result.error?.issues ?? []).map(({ path, message }) => `${path.join('.')}: ${message}`);
}

describe('editBody', () => {
  it('should check, trim and fill the settings like a schema of the same fields', () => {
    const body = { description: ' new ', targets: [{ arn: 'arn:queue', role: 'r', extra: 1 }] };

    expect(schema.parse(body)).toEqual({
      description: 'new',
      targets: [{ arn: 'arn:queue', role: 'r' }],
      filters: [],
      loaded: undefined,
    });
  });

  it('should refuse every wrong value of a body without loaded', () => {
    expect(refusals({ description: 'much too long', targets: [STORED] })).toEqual([
      'description: Too long',
      'targets.0.role: Choose a role',
    ]);
    expect(refusals({ targets: 'none' })).toHaveLength(1);
  });

  it('should pass the stored values that the user did not change', () => {
    const added = { arn: 'arn:other', role: 'r' };
    const loaded = { description: 'much too long', targets: [STORED] };

    const body = schema.parse({ ...loaded, targets: [added, STORED], loaded });

    expect(body).toEqual({
      description: 'much too long',
      targets: [added, STORED],
      filters: [],
      loaded,
    });
  });

  it('should pass a stored entry that moved up because the user removed one', () => {
    const listSchema = editBody(
      { names: z.array(z.string().max(3, 'Too long')) },
      z.object({ names: z.array(z.string()) }),
    );
    const loaded = { names: ['one', 'a stored name'] };

    expect(listSchema.safeParse({ names: ['a stored name'], loaded }).success).toBe(true);
    expect(listSchema.safeParse({ names: ['another name'], loaded }).success).toBe(false);
  });

  it('should still refuse a wrong value that the user entered', () => {
    const loaded = { description: 'much too long', targets: [STORED] };

    expect(refusals({ ...loaded, description: 'also too long', loaded })).toEqual([
      'description: Too long',
    ]);
    expect(refusals({ ...loaded, targets: [STORED, { arn: 'arn:other' }], loaded })).toEqual([
      'targets.1.role: Choose a role',
    ]);
  });

  it('should pass a resource that has no entries as it is', () => {
    const loaded = { targets: [] };

    expect(refusals({ description: 'new', targets: [], loaded })).toEqual([]);
    expect(refusals({ targets: [], loaded: { targets: [STORED] } })).toEqual([
      'targets: Add a target',
    ]);
  });
});
