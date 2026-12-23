import { z } from 'zod';
import { portSchema } from '../../ec2/load-balancers/load-balancing-schemas.js';
import { namespaceSchema } from '../cloud-map/namespace-schema.js';

const MAX_ID_LENGTH = 64;
const MAX_NAME_LENGTH = 127;
const MAX_CONTAINER_NAME_LENGTH = 255;
const MAX_TTL_SECONDS = 2_147_483_647;
const NAME_LABEL = '[a-zA-Z0-9_](?:[a-zA-Z0-9_-]{0,61}[a-zA-Z0-9_])?';
const NAME_PATTERN = new RegExp(`^${NAME_LABEL}(?:\\.${NAME_LABEL})*$`);

const newServiceSchema = z.object({
  type: z.literal('new'),
  name: z
    .string()
    .max(MAX_NAME_LENGTH)
    .regex(NAME_PATTERN, 'Use letters, numbers, underscores and hyphens, with periods between'),
  /** A DNS namespace. A name that nobody has yet becomes a private one in the VPC. */
  namespace: namespaceSchema,
  vpcId: z.string().min(1).max(MAX_ID_LENGTH),
  recordType: z.enum(['A', 'SRV']),
  ttlSeconds: z.int().min(0).max(MAX_TTL_SECONDS),
});

const existingServiceSchema = z.object({
  type: z.literal('existing'),
  id: z.string().min(1).max(MAX_ID_LENGTH),
});

/** "Service discovery" of Create service and Update service. */
export const serviceDiscoverySchema = z
  .object({
    service: z.discriminatedUnion('type', [newServiceSchema, existingServiceSchema]),
    /** The port that SRV records name. */
    container: z
      .object({ name: z.string().min(1).max(MAX_CONTAINER_NAME_LENGTH), port: portSchema })
      .optional(),
  })
  .refine(
    ({ service, container }) =>
      service.type === 'existing' || service.recordType !== 'SRV' || container !== undefined,
    { message: 'An SRV record needs a container and its port', path: ['container'] },
  );

export type ServiceDiscoveryInput = z.infer<typeof serviceDiscoverySchema>;
export type NewDiscoveryServiceInput = z.infer<typeof newServiceSchema>;
