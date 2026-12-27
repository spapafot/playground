import { z } from 'zod';
import { tagsInputSchema } from '../lightsail-schemas.js';

/** GetContainerServicePowers' power names; the API model refuses any other. */
export const CONTAINER_POWER_NAMES = [
  'nano',
  'micro',
  'small',
  'medium',
  'large',
  'xlarge',
] as const;
export const CONTAINER_PROTOCOLS = ['HTTP', 'HTTPS', 'TCP', 'UDP'] as const;
export const MIN_SCALE = 1;
export const MAX_SCALE = 20;

const MAX_SERVICE_NAME_LENGTH = 63;
const MAX_CONTAINER_NAME_LENGTH = 53;
const MAX_DOMAIN_NAME_LENGTH = 253;
const MAX_PORT = 65_535;
// Playground's safety limits: AWS documents none for these
const MAX_CONTAINERS_PER_DEPLOYMENT = 50;
const MAX_IMAGE_LENGTH = 256;
const MAX_COMMAND_PARTS = 100;
const MAX_COMMAND_PART_LENGTH = 4096;
const MAX_ENVIRONMENT_VARIABLES = 100;
const MAX_ENVIRONMENT_VALUE_LENGTH = 4096;
const MAX_PORTS_PER_CONTAINER = 50;
const MAX_HEALTH_CHECK_PATH_LENGTH = 1024;
// The health check ranges of the ContainerServiceHealthCheckConfig documentation
const MIN_THRESHOLD = 2;
const MAX_THRESHOLD = 10;
const MIN_TIMEOUT_SECONDS = 2;
const MAX_TIMEOUT_SECONDS = 60;
const MIN_INTERVAL_SECONDS = 5;
const MAX_INTERVAL_SECONDS = 300;

/**
 * Container service and container names: lower-case letters, digits and hyphens, not starting
 * or ending with a hyphen (AWS's rule; the emulator also takes upper case and underscores).
 */
export const DNS_LABEL_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
export const DNS_LABEL_MESSAGE =
  'Use lower-case letters, numbers and hyphens; start and end with a letter or number';
/** Environment variable names as a shell accepts them (convention). */
export const ENVIRONMENT_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const PORT_KEY_PATTERN = /^\d{1,5}$/;
/** "200", "200,202" or "200-299": HTTP codes between 200 and 499 (AWS's rule). */
export const SUCCESS_CODES_PATTERN = /^\d{3}(-\d{3})?(,\d{3}(-\d{3})?)*$/;
const MIN_SUCCESS_CODE = 200;
const MAX_SUCCESS_CODE = 499;

export const serviceNameSchema = z
  .string()
  .min(1)
  .max(MAX_SERVICE_NAME_LENGTH)
  .regex(DNS_LABEL_PATTERN, DNS_LABEL_MESSAGE);

const containerNameSchema = z
  .string()
  .min(1)
  .max(MAX_CONTAINER_NAME_LENGTH)
  .regex(DNS_LABEL_PATTERN, DNS_LABEL_MESSAGE);

export const powerSchema = z.enum(CONTAINER_POWER_NAMES);
export const scaleSchema = z.number().int().min(MIN_SCALE).max(MAX_SCALE);

const portKeySchema = z
  .string()
  .regex(PORT_KEY_PATTERN, 'Use a port number')
  .refine((port) => Number(port) >= 1 && Number(port) <= MAX_PORT, {
    message: 'Use a port from 1 to 65535',
  });

const containerInputSchema = z.object({
  image: z.string().trim().min(1).max(MAX_IMAGE_LENGTH),
  command: z.array(z.string().max(MAX_COMMAND_PART_LENGTH)).max(MAX_COMMAND_PARTS).default([]),
  environment: z
    .record(
      z.string().regex(ENVIRONMENT_KEY_PATTERN, 'Use letters, numbers and underscores'),
      z.string().max(MAX_ENVIRONMENT_VALUE_LENGTH),
    )
    .refine((environment) => Object.keys(environment).length <= MAX_ENVIRONMENT_VARIABLES, {
      message: `Use at most ${MAX_ENVIRONMENT_VARIABLES} environment variables`,
    })
    .default({}),
  ports: z
    .record(portKeySchema, z.enum(CONTAINER_PROTOCOLS))
    .refine((ports) => Object.keys(ports).length <= MAX_PORTS_PER_CONTAINER, {
      message: `Open at most ${MAX_PORTS_PER_CONTAINER} ports`,
    })
    .default({}),
});

function areSuccessCodesInRange(successCodes: string): boolean {
  return successCodes
    .split(/[,-]/)
    .map(Number)
    .every((code) => code >= MIN_SUCCESS_CODE && code <= MAX_SUCCESS_CODE);
}

const healthCheckInputSchema = z.object({
  path: z
    .string()
    .startsWith('/', 'Start the path with /')
    .max(MAX_HEALTH_CHECK_PATH_LENGTH)
    .optional(),
  successCodes: z
    .string()
    .regex(SUCCESS_CODES_PATTERN, 'Use codes such as 200, 200,202 or 200-299')
    .refine(areSuccessCodesInRange, { message: 'Use HTTP codes from 200 to 499' })
    .optional(),
  healthyThreshold: z.number().int().min(MIN_THRESHOLD).max(MAX_THRESHOLD).optional(),
  unhealthyThreshold: z.number().int().min(MIN_THRESHOLD).max(MAX_THRESHOLD).optional(),
  timeoutSeconds: z.number().int().min(MIN_TIMEOUT_SECONDS).max(MAX_TIMEOUT_SECONDS).optional(),
  intervalSeconds: z.number().int().min(MIN_INTERVAL_SECONDS).max(MAX_INTERVAL_SECONDS).optional(),
});

const publicEndpointInputSchema = z.object({
  containerName: containerNameSchema,
  containerPort: z.number().int().min(1).max(MAX_PORT),
  healthCheck: healthCheckInputSchema.optional(),
});

const deploymentFieldsSchema = z.object({
  containers: z.record(containerNameSchema, containerInputSchema),
  publicEndpoint: publicEndpointInputSchema.optional(),
});

function checkDeployment(
  deployment: z.infer<typeof deploymentFieldsSchema>,
  issues: z.RefinementCtx,
): void {
  const containerCount = Object.keys(deployment.containers).length;
  if (containerCount === 0 || containerCount > MAX_CONTAINERS_PER_DEPLOYMENT) {
    issues.addIssue({
      code: 'custom',
      path: ['containers'],
      message: `Describe 1 to ${MAX_CONTAINERS_PER_DEPLOYMENT} containers`,
    });
  }
  const endpoint = deployment.publicEndpoint;
  if (!endpoint) return;
  const container = deployment.containers[endpoint.containerName];
  if (!container) {
    issues.addIssue({
      code: 'custom',
      path: ['publicEndpoint', 'containerName'],
      message: 'Name a container of this deployment',
    });
    return;
  }
  if (!(String(endpoint.containerPort) in container.ports)) {
    issues.addIssue({
      code: 'custom',
      path: ['publicEndpoint', 'containerPort'],
      message: `Port ${endpoint.containerPort} is not open on the container ${endpoint.containerName}`,
    });
  }
}

/** A deployment: containers by name, and the container and port that serve the public URL. */
export const deploymentInputSchema = deploymentFieldsSchema.superRefine(checkDeployment);

export const createDeploymentSchema = deploymentFieldsSchema
  .extend({
    /** The version that the form started from, null for the first deployment. */
    loadedVersion: z.number().int().nullable().optional(),
  })
  .superRefine(checkDeployment);

export const createContainerServiceSchema = z.object({
  serviceName: serviceNameSchema,
  power: powerSchema,
  scale: scaleSchema,
  tags: tagsInputSchema.default([]),
  deployment: deploymentInputSchema.optional(),
});

export const updateContainerServiceSchema = z
  .object({
    power: powerSchema.optional(),
    scale: scaleSchema.optional(),
    isDisabled: z.boolean().optional(),
    /** The capacity that the form was opened with. */
    loaded: z.object({ power: z.string().nullable(), scale: z.number() }).optional(),
  })
  .refine(
    (update) =>
      update.power !== undefined || update.scale !== undefined || update.isDisabled !== undefined,
    { message: 'Change the power, the scale or isDisabled' },
  );

export const attachCertificateSchema = z.object({ certificateName: z.string().min(1) });

export const detachCertificateSchema = z.object({
  /** The domains of the certificate that the dialog named. */
  loaded: z.array(z.string()).optional(),
});

export const domainAssignmentSchema = z.object({
  certificateName: z.string().min(1),
  domainName: z.string().trim().toLowerCase().min(1).max(MAX_DOMAIN_NAME_LENGTH),
});

export type DeploymentInput = z.infer<typeof deploymentInputSchema>;
export type DomainAssignmentInput = z.infer<typeof domainAssignmentSchema>;
export type CreateDeploymentInput = z.infer<typeof createDeploymentSchema>;
export type CreateContainerServiceInput = z.infer<typeof createContainerServiceSchema>;
export type UpdateContainerServiceInput = z.infer<typeof updateContainerServiceSchema>;
