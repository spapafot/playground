import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import {
  listenerCertificateSchema,
  listenerChangesSchema,
  listenerSchema,
  removeCertificatesSchema,
  rulePrioritiesSchema,
  ruleSchema,
} from './listener-schemas.js';
import type { createListenersService } from './listeners-service.js';
import { loadBalancerNameSchema } from './load-balancing-schemas.js';

/** The hex ID at the end of a listener or rule ARN. */
const ARN_ID_PATTERN = /^[0-9a-f]+$/;

const nameParam = z.object({ name: loadBalancerNameSchema });
const listenerParam = nameParam.extend({
  listenerId: z.string().regex(ARN_ID_PATTERN, 'Expected a listener ID'),
});
const ruleParam = listenerParam.extend({
  ruleId: z.string().regex(ARN_ID_PATTERN, 'Expected a rule ID'),
});

/** Mounted at /elbv2/:name/listeners of the load balancer routes. */
export function createListenersRoutes(service: ReturnType<typeof createListenersService>) {
  const LISTENERS = '/elbv2/:name/listeners';
  const LISTENER = `${LISTENERS}/:listenerId` as const;
  return new Hono()
    .get(LISTENERS, validate('param', nameParam), async (context) =>
      context.json({ listeners: await service.listListeners(context.req.valid('param').name) }),
    )
    .post(
      LISTENERS,
      validate('param', nameParam),
      validate('json', listenerSchema),
      async (context) => {
        const { name } = context.req.valid('param');
        const listener = await service.addListener(name, context.req.valid('json'));
        return context.json({ listener }, 201);
      },
    )
    .patch(
      LISTENER,
      validate('param', listenerParam),
      validate('json', listenerChangesSchema),
      async (context) => {
        const { name, listenerId } = context.req.valid('param');
        const listener = await service.updateListener(name, listenerId, context.req.valid('json'));
        return context.json({ listener });
      },
    )
    .delete(LISTENER, validate('param', listenerParam), async (context) => {
      const { name, listenerId } = context.req.valid('param');
      await service.deleteListener(name, listenerId);
      return context.body(null, 204);
    })
    .get(`${LISTENER}/certificates`, validate('param', listenerParam), async (context) => {
      const { name, listenerId } = context.req.valid('param');
      return context.json({ certificates: await service.listCertificates(name, listenerId) });
    })
    .post(
      `${LISTENER}/certificates`,
      validate('param', listenerParam),
      validate('json', listenerCertificateSchema),
      async (context) => {
        const { name, listenerId } = context.req.valid('param');
        await service.addCertificate(name, listenerId, context.req.valid('json'));
        return context.body(null, 204);
      },
    )
    .post(
      `${LISTENER}/certificates/remove`,
      validate('param', listenerParam),
      validate('json', removeCertificatesSchema),
      async (context) => {
        const { name, listenerId } = context.req.valid('param');
        const { certificateArns } = context.req.valid('json');
        await service.removeCertificates(name, listenerId, certificateArns);
        return context.body(null, 204);
      },
    )
    .get(`${LISTENER}/rules`, validate('param', listenerParam), async (context) => {
      const { name, listenerId } = context.req.valid('param');
      return context.json({ rules: await service.listRules(name, listenerId) });
    })
    .post(
      `${LISTENER}/rules`,
      validate('param', listenerParam),
      validate('json', ruleSchema),
      async (context) => {
        const { name, listenerId } = context.req.valid('param');
        const rule = await service.createRule(name, listenerId, context.req.valid('json'));
        return context.json({ rule }, 201);
      },
    )
    .put(
      `${LISTENER}/rule-priorities`,
      validate('param', listenerParam),
      validate('json', rulePrioritiesSchema),
      async (context) => {
        const { name, listenerId } = context.req.valid('param');
        const { priorities } = context.req.valid('json');
        await service.setRulePriorities(name, listenerId, priorities);
        return context.body(null, 204);
      },
    )
    .patch(
      `${LISTENER}/rules/:ruleId`,
      validate('param', ruleParam),
      validate('json', ruleSchema.partial()),
      async (context) => {
        const { name, listenerId, ruleId } = context.req.valid('param');
        await service.updateRule(name, listenerId, ruleId, context.req.valid('json'));
        return context.body(null, 204);
      },
    )
    .delete(`${LISTENER}/rules/:ruleId`, validate('param', ruleParam), async (context) => {
      const { name, listenerId, ruleId } = context.req.valid('param');
      await service.deleteRule(name, listenerId, ruleId);
      return context.body(null, 204);
    });
}
