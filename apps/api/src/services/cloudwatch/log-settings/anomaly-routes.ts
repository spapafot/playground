import { EvaluationFrequency } from '@aws-sdk/client-cloudwatch-logs';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { logGroupName } from '../logs/routes.js';
import type { AnomalyDetectorsService } from './anomaly-detectors-service.js';
import { filterPattern } from './log-settings-schemas.js';

/** Anomalies stay visible for 7 to 90 days. */
const MIN_VISIBILITY_DAYS = 7;
const MAX_VISIBILITY_DAYS = 90;

const evaluationFrequency = z.enum(
  Object.values(EvaluationFrequency) as [EvaluationFrequency, ...EvaluationFrequency[]],
);

const anomalyVisibilityTime = z
  .number()
  .int()
  .min(MIN_VISIBILITY_DAYS, `Anomalies stay visible for at least ${MIN_VISIBILITY_DAYS} days`)
  .max(MAX_VISIBILITY_DAYS, `Anomalies stay visible for at most ${MAX_VISIBILITY_DAYS} days`);

const createDetectorSchema = z.object({
  name: z.string().trim().min(1, 'Enter a detector name'),
  logGroupName,
  evaluationFrequency,
  filterPattern: filterPattern.optional(),
  anomalyVisibilityTime: anomalyVisibilityTime.optional(),
});

const updateDetectorSchema = z.object({
  enabled: z.boolean(),
  evaluationFrequency,
  filterPattern: filterPattern.optional(),
  anomalyVisibilityTime: anomalyVisibilityTime.optional(),
  // What the form was opened with: only what differs from it is saved
  loaded: z
    .object({
      enabled: z.boolean(),
      evaluationFrequency: evaluationFrequency.optional(),
      filterPattern: z.string().optional(),
      anomalyVisibilityTime: z.number().optional(),
    })
    .optional(),
});

const listAnomaliesQuery = z.object({ detectorArn: z.string().min(1).optional() });

/** Detectors are named by ARN, sent percent-encoded in the path. */
export function createAnomalyRoutes(service: AnomalyDetectorsService) {
  return new Hono()
    .get('/anomaly-detectors', async (context) =>
      context.json({ anomalyDetectors: await service.listDetectors() }),
    )
    .get('/log-groups/:name/anomaly-detectors', async (context) =>
      context.json({ anomalyDetectors: await service.listDetectors(context.req.param('name')) }),
    )
    .post('/anomaly-detectors', validate('json', createDetectorSchema), async (context) => {
      const anomalyDetector = await service.createDetector(context.req.valid('json'));
      return context.json({ anomalyDetector }, 201);
    })
    .put('/anomaly-detectors/:arn', validate('json', updateDetectorSchema), async (context) => {
      const { loaded, ...edited } = context.req.valid('json');
      await service.updateDetector(context.req.param('arn'), edited, loaded);
      return context.body(null, 204);
    })
    .delete('/anomaly-detectors/:arn', async (context) => {
      await service.deleteDetector(context.req.param('arn'));
      return context.body(null, 204);
    })
    .get('/anomalies', validate('query', listAnomaliesQuery), async (context) =>
      context.json({
        anomalies: await service.listAnomalies(context.req.valid('query').detectorArn),
      }),
    );
}
