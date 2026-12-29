import { Hono } from 'hono';
import type { Route53Service } from './route53-service.js';

export function createRoute53Routes(service: Route53Service): Hono {
  return new Hono().get('/hosted-zones', async (context) =>
    context.json({ hostedZones: await service.listHostedZones() }),
  );
}
