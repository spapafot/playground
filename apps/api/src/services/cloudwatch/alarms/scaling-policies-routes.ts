import { Hono } from 'hono';
import type { ScalingPoliciesService } from './scaling-policies-service.js';

/** The EC2 Auto Scaling policies the create alarm wizard offers as alarm actions. */
export function createScalingPoliciesRoutes(service: ScalingPoliciesService) {
  return new Hono().get('/alarm-scaling-policies', async (context) =>
    context.json({ scalingPolicies: await service.listScalingPolicies() }),
  );
}
