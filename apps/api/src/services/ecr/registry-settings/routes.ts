import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { loadedPolicySchema, policyTextSchema } from '../policy-text.js';
import type { RegistrySettingsService } from './registry-settings-service.js';

const MAX_REGISTRY_POLICY_LENGTH = 10240;
const MAX_FILTER_LENGTH = 256;
const MAX_SCAN_FILTERS = 100;
const MAX_REPLICATION_RULES = 10;
const MAX_DESTINATIONS = 25;
const MAX_PREFIX_FILTERS = 100;
const SCAN_FILTER_PATTERN = /^(?:[a-z0-9*]+(?:[._-][a-z0-9*]+)*\/)*[a-z0-9*]+(?:[._-][a-z0-9*]+)*$/;
const PREFIX_PATTERN = /^(?:[a-z0-9]+(?:[._-][a-z0-9]*)*\/)*[a-z0-9]*(?:[._-][a-z0-9]*)*$/;

const policySchema = z.object({
  policy: policyTextSchema(MAX_REGISTRY_POLICY_LENGTH),
  loaded: loadedPolicySchema,
});
const policyDeletionSchema = z.object({ loaded: loadedPolicySchema });

const scanFiltersSchema = z
  .array(
    z
      .string()
      .min(1)
      .max(MAX_FILTER_LENGTH)
      .regex(SCAN_FILTER_PATTERN, 'Use lowercase letters, numbers, ._-/ and the wildcard *'),
  )
  .default([]);

const scanTypeSchema = z.enum(['BASIC', 'ENHANCED']);
const loadedFiltersSchema = z.array(z.string());

const scanningSchema = z
  .object({
    scanType: scanTypeSchema,
    continuousScanFilters: scanFiltersSchema,
    scanOnPushFilters: scanFiltersSchema,
    /** What the page loaded: the save needs it to be the current configuration. */
    loaded: z.object({
      scanType: scanTypeSchema,
      continuousScanFilters: loadedFiltersSchema,
      scanOnPushFilters: loadedFiltersSchema,
      manualScanFilters: loadedFiltersSchema,
    }),
  })
  .refine((input) => input.scanType === 'ENHANCED' || input.continuousScanFilters.length === 0, {
    path: ['continuousScanFilters'],
    message: 'Continuous scanning needs the scan type ENHANCED',
  })
  .refine(
    (input) =>
      input.continuousScanFilters.length + input.scanOnPushFilters.length <= MAX_SCAN_FILTERS,
    { path: ['scanOnPushFilters'], message: `Use at most ${MAX_SCAN_FILTERS} filters` },
  );

const replicationSchema = z.object({
  rules: z
    .array(
      z.object({
        destinations: z
          .array(
            z.object({
              region: z.string().regex(/^[a-z]{2}(?:-[a-z]+)+-\d+$/, 'Expected an AWS Region'),
              registryId: z.string().regex(/^\d{12}$/, 'Expected a 12-digit account ID'),
            }),
          )
          .min(1, 'Add at least one destination')
          .max(MAX_DESTINATIONS),
        prefixFilters: z
          .array(
            z
              .string()
              .min(1)
              .max(MAX_FILTER_LENGTH)
              .regex(PREFIX_PATTERN, 'Use lowercase letters, numbers and ._-/'),
          )
          .max(MAX_PREFIX_FILTERS)
          .default([]),
      }),
    )
    .max(MAX_REPLICATION_RULES),
  /** The rules the page loaded: the save needs them to be the current ones. */
  loaded: z.array(
    z.object({
      destinations: z.array(z.object({ region: z.string(), registryId: z.string() })),
      prefixFilters: loadedFiltersSchema,
    }),
  ),
});

export function createRegistrySettingsRoutes(service: RegistrySettingsService) {
  return new Hono()
    .get('/registry/policy', async (context) =>
      context.json({ policy: await service.getRegistryPolicy() }),
    )
    .put('/registry/policy', validate('json', policySchema), async (context) => {
      const { policy, loaded } = context.req.valid('json');
      await service.setRegistryPolicy(policy, loaded);
      return context.body(null, 204);
    })
    .delete('/registry/policy', validate('json', policyDeletionSchema), async (context) => {
      await service.deleteRegistryPolicy(context.req.valid('json').loaded);
      return context.body(null, 204);
    })
    .get('/registry/scanning', async (context) =>
      context.json({ scanning: await service.getScanning() }),
    )
    .put('/registry/scanning', validate('json', scanningSchema), async (context) => {
      const { loaded, ...scanning } = context.req.valid('json');
      await service.setScanning(scanning, loaded);
      return context.body(null, 204);
    })
    .get('/registry/replication', async (context) =>
      context.json({ replication: await service.getReplication() }),
    )
    .put('/registry/replication', validate('json', replicationSchema), async (context) => {
      const { rules, loaded } = context.req.valid('json');
      await service.setReplication(rules, loaded);
      return context.body(null, 204);
    })
    .get('/repositories/:name/images/:digest/replication', async (context) => {
      const { name, digest } = context.req.param();
      return context.json({
        replicationStatuses: await service.getReplicationStatuses(name, digest),
      });
    });
}
