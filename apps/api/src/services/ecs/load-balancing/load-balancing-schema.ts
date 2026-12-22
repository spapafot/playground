import { z } from 'zod';
import {
  loadBalancerNameSchema,
  portSchema,
  securityGroupIdsSchema,
  subnetIdSchema,
} from '../../ec2/load-balancers/load-balancing-schemas.js';

const MAX_CONTAINER_NAME_LENGTH = 255;
/** The largest healthCheckGracePeriodSeconds ECS takes. */
const MAX_GRACE_PERIOD_SECONDS = 2_147_483_647;
const MAX_HEALTH_CHECK_PATH_LENGTH = 1024;
const MAX_PATH_PATTERN_LENGTH = 128;
const MAX_RULE_PRIORITY = 50_000;

export const gracePeriodSchema = z.number().int().min(0).max(MAX_GRACE_PERIOD_SECONDS);

const loadBalancerSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('existing'), name: loadBalancerNameSchema }),
  z.object({
    kind: z.literal('new'),
    name: loadBalancerNameSchema,
    subnetIds: z.array(subnetIdSchema).min(1, 'Choose at least one subnet'),
    securityGroupIds: securityGroupIdsSchema.default([]),
  }),
]);

const listenerSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('existing'),
    listenerId: z.string().regex(/^[0-9a-f]+$/, 'Expected a listener ID'),
  }),
  z.object({ kind: z.literal('new'), port: portSchema }),
]);

const targetGroupSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('existing'), name: loadBalancerNameSchema }),
  z.object({
    kind: z.literal('new'),
    name: loadBalancerNameSchema,
    vpcId: z.string().regex(/^vpc-[0-9a-f]+$/, 'Expected a VPC ID'),
    healthCheckPath: z
      .string()
      .startsWith('/', 'The path must start with /')
      .max(MAX_HEALTH_CHECK_PATH_LENGTH)
      .optional(),
    /** The rule that sends traffic from an existing Application Load Balancer listener. */
    rule: z
      .object({
        pathPattern: z.string().min(1).max(MAX_PATH_PATTERN_LENGTH),
        priority: z.number().int().min(1).max(MAX_RULE_PRIORITY),
      })
      .optional(),
  }),
]);

/** "Load balancing" of Create service and Update service. */
export const loadBalancingSchema = z
  .object({
    type: z.enum(['application', 'network']),
    containerName: z.string().min(1).max(MAX_CONTAINER_NAME_LENGTH),
    containerPort: portSchema,
    healthCheckGracePeriodSeconds: gracePeriodSchema.default(0),
    loadBalancer: loadBalancerSchema,
    listener: listenerSchema,
    targetGroup: targetGroupSchema,
  })
  .refine((input) => input.loadBalancer.kind === 'existing' || input.listener.kind === 'new', {
    message: 'A new load balancer needs a new listener',
    path: ['listener'],
  })
  .refine(
    (input) =>
      input.listener.kind === 'new' ||
      input.targetGroup.kind === 'existing' ||
      (input.type === 'application' && input.targetGroup.rule !== undefined),
    {
      message: 'A new target group on an existing listener needs a path pattern and a priority',
      path: ['targetGroup'],
    },
  );

export type LoadBalancingInput = z.infer<typeof loadBalancingSchema>;
