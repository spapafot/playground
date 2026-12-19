import { Hono } from 'hono';
import type { IamContext } from '../iam-context.js';
import { getCredentialReport } from './credential-report-service.js';

export function createCredentialReportRoutes(context: IamContext): Hono {
  const routes = new Hono();
  // POST: it may start a report generation in IAM
  routes.post('/credential-report', async (c) =>
    c.json({ report: await getCredentialReport(context) }),
  );
  return routes;
}
