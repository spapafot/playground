import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import type { BedrockAreaRoutes } from '../bedrock-context.js';
import { saveTagsSchema } from '../shared/bedrock-tags.js';
import { getEvaluationReport } from './evaluation-report.js';
import {
  createEvaluationJobSchema,
  deleteEvaluationJobsSchema,
  listEvaluationJobsSchema,
} from './evaluation-schemas.js';
import {
  createEvaluationJob,
  deleteEvaluationJobs,
  getEvaluationJob,
  listEvaluationJobs,
  listEvaluationJobTags,
  saveEvaluationJobTags,
  stopEvaluationJob,
} from './evaluations-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

/** Evaluations of models and RAG systems. The ARN is one URL-encoded path segment. */
export const createEvaluationRoutes: BedrockAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/evaluation-jobs', validate('query', listEvaluationJobsSchema), async (c) =>
    c.json({
      evaluationJobs: await listEvaluationJobs(context, c.req.valid('query').applicationType),
    }),
  );
  routes.post('/evaluation-jobs', validate('json', createEvaluationJobSchema), async (c) => {
    const evaluationJob = await createEvaluationJob(context, c.req.valid('json'));
    return c.json({ evaluationJob }, HTTP_CREATED);
  });
  routes.post(
    '/evaluation-jobs/batch-delete',
    validate('json', deleteEvaluationJobsSchema),
    async (c) => c.json(await deleteEvaluationJobs(context, c.req.valid('json').jobArns)),
  );
  routes.get('/evaluation-jobs/:arn', async (c) =>
    c.json({ evaluationJob: await getEvaluationJob(context, c.req.param('arn')) }),
  );
  routes.get('/evaluation-jobs/:arn/report', async (c) =>
    c.json({ report: await getEvaluationReport(context, c.req.param('arn')) }),
  );
  routes.post('/evaluation-jobs/:arn/stop', async (c) => {
    await stopEvaluationJob(context, c.req.param('arn'));
    return c.body(null, HTTP_NO_CONTENT);
  });
  routes.get('/evaluation-jobs/:arn/tags', async (c) =>
    c.json({ tags: await listEvaluationJobTags(context, c.req.param('arn')) }),
  );
  routes.put('/evaluation-jobs/:arn/tags', validate('json', saveTagsSchema), async (c) => {
    await saveEvaluationJobTags(context, c.req.param('arn'), c.req.valid('json'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  return routes;
};
