import { z } from 'zod';
import { portSchema } from '../../ec2/load-balancers/load-balancing-schemas.js';
import { namespaceSchema } from '../cloud-map/namespace-schema.js';

const MAX_PORT_NAME_LENGTH = 64;
const MAX_DISCOVERY_NAME_LENGTH = 64;
const MAX_DNS_NAME_LENGTH = 127;
const MAX_ENDPOINTS = 100;

const endpointSchema = z
  .object({
    /** The name of a port mapping in the task definition. */
    portName: z.string().trim().min(1).max(MAX_PORT_NAME_LENGTH),
    /** ECS uses the port name when it is left out. */
    discoveryName: z
      .string()
      .max(MAX_DISCOVERY_NAME_LENGTH)
      .regex(
        /^[a-z0-9_][a-z0-9_-]*$/,
        'Use lowercase letters, numbers, underscores and hyphens, not starting with a hyphen',
      )
      .optional(),
    /** ECS uses "<discovery name>.<namespace>" when it is left out. */
    dnsName: z
      .string()
      .max(MAX_DNS_NAME_LENGTH)
      .regex(
        /^[a-z0-9_.][a-z0-9_.-]*$/,
        'Use lowercase letters, numbers, underscores, hyphens and periods, not starting with a hyphen',
      )
      .optional(),
    /** The endpoint has no client alias without it. */
    port: portSchema.optional(),
    /** For an update: the endpoint does not take over the settings of the one with its port name. */
    isNew: z.boolean().optional(),
  })
  // ECS drops an alias without a port
  .refine(({ dnsName, port }) => dnsName === undefined || port !== undefined, {
    path: ['port'],
    message: 'A DNS name needs a port',
  });

/** "Service Connect" of Create service and Update service. */
export const serviceConnectSchema = z.object({
  namespace: namespaceSchema,
  /** Empty for a service that only calls the others in the namespace. */
  endpoints: z
    .array(endpointSchema)
    .max(MAX_ENDPOINTS)
    .refine(
      (endpoints) => new Set(endpoints.map(({ portName }) => portName)).size === endpoints.length,
      'Each port can be named once',
    ),
});

export type ServiceConnectInput = z.infer<typeof serviceConnectSchema>;
