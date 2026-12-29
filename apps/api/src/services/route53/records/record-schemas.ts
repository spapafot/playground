import type { ResourceRecordSetRegion } from '@aws-sdk/client-route-53';
import { z } from 'zod';
import { AZ_AFFINITY_LOCATION_TYPES, RECORD_TYPES } from './record-types.js';

const MAX_TTL_SECONDS = 2_147_483_647;
const MAX_WEIGHT = 255;
const MAX_BIAS = 99;
const MAX_NAME_LENGTH = 1024;
const MAX_RECORD_ID_LENGTH = 128;
/** What Route 53 takes in one batch. */
const MAX_RECORDS_PER_BATCH = 1000;

export const recordTypeSchema = z.enum(RECORD_TYPES);
const code = z.string().min(1).nullable();

const routingSchema = z.discriminatedUnion('policy', [
  z.object({ policy: z.literal('simple') }),
  z.object({ policy: z.literal('weighted'), weight: z.int().min(0).max(MAX_WEIGHT) }),
  z.object({
    policy: z.literal('latency'),
    region: z
      .string()
      .min(1)
      .transform((region) => region as ResourceRecordSetRegion),
  }),
  z.object({ policy: z.literal('failover'), role: z.enum(['PRIMARY', 'SECONDARY']) }),
  z.object({ policy: z.literal('multivalue') }),
  z.object({
    policy: z.literal('geolocation'),
    continentCode: code,
    countryCode: code,
    subdivisionCode: code,
  }),
  z.object({
    policy: z.literal('geoproximity'),
    awsRegion: code,
    localZoneGroup: code,
    coordinates: z.object({ latitude: z.string(), longitude: z.string() }).nullable(),
    bias: z.int().min(-MAX_BIAS).max(MAX_BIAS),
  }),
  z.object({
    policy: z.literal('ip-based'),
    collectionId: z.string().min(1),
    locationName: z.string().min(1),
  }),
  z.object({
    policy: z.literal('az-affinity'),
    locationType: z.enum(AZ_AFFINITY_LOCATION_TYPES),
    locationId: code,
  }),
]);

const recordFields = z.object({
  name: z.string().min(1).max(MAX_NAME_LENGTH),
  type: recordTypeSchema,
  setIdentifier: z.string().min(1).max(MAX_RECORD_ID_LENGTH).nullable(),
  ttl: z.int().min(0).max(MAX_TTL_SECONDS).nullable(),
  values: z.array(z.string().min(1)),
  alias: z
    .object({
      hostedZoneId: z.string().min(1),
      dnsName: z.string().min(1),
      evaluateTargetHealth: z.boolean(),
    })
    .nullable(),
  routing: routingSchema,
  healthCheckId: z.string().min(1).nullable(),
});

type RecordFields = z.output<typeof recordFields>;

/** The rules between the fields, which Route 53 answers with the name of its own parameters. */
function checkRecord(record: RecordFields, context: z.RefinementCtx): void {
  const refuse = (path: keyof RecordFields, message: string) =>
    context.addIssue({ code: 'custom', path: [path], message });
  if (!record.alias && record.values.length === 0) refuse('values', 'Enter at least one value.');
  if (!record.alias && record.ttl === null) refuse('ttl', 'Enter a TTL.');
  if (record.routing.policy !== 'simple' && record.setIdentifier === null) {
    refuse('setIdentifier', 'Enter a record ID.');
  }
}

const recordSchema = recordFields.superRefine(checkRecord);
const loadedRecordSchema = recordFields.extend({ trafficPolicyInstanceId: z.string().nullable() });

const oneBatch = `Choose 1 to ${MAX_RECORDS_PER_BATCH} records.`;

export const createRecordsSchema = z.object({
  records: z
    .array(
      recordFields.extend({ isProtected: z.boolean().default(false) }).superRefine(checkRecord),
    )
    .min(1, oneBatch)
    .max(MAX_RECORDS_PER_BATCH, oneBatch),
});

export const updateRecordSchema = z.object({
  loaded: loadedRecordSchema,
  record: recordSchema,
  loadedGroup: z.array(loadedRecordSchema).default([]),
});

export const deleteRecordsSchema = z.object({
  records: z.array(loadedRecordSchema).min(1, oneBatch).max(MAX_RECORDS_PER_BATCH, oneBatch),
});

export const testRecordSchema = z.object({
  recordName: z.string().min(1),
  recordType: recordTypeSchema,
  resolverIp: z.string().min(1).optional(),
  clientSubnetIp: z.string().min(1).optional(),
  clientSubnetMask: z.string().min(1).optional(),
});
