import { z } from 'zod';
import { roleChoiceSchema } from '../execution-role/new-role.js';
import { functionUrlSchema } from '../function-url/function-url-schema.js';
import { arnSchema, functionNameSchema, tagsSchema } from '../lambda-common.js';
import { findBlueprint } from './blueprints.js';
import { isPythonRuntime } from './default-code.js';
import { durableSchema, runtimeSchema, vpcSchema } from './function-settings.js';

export const createFunctionSchema = z
  .object({
    functionName: functionNameSchema,
    runtime: runtimeSchema,
    architecture: z.enum(['x86_64', 'arm64']).default('x86_64'),
    executionRole: roleChoiceSchema,
    blueprintId: z
      .string()
      .refine((id) => findBlueprint(id) !== undefined, 'Unknown blueprint')
      .optional(),
    tags: tagsSchema.optional(),
    vpc: vpcSchema.optional(),
    functionUrl: functionUrlSchema.optional(),
    codeSigningConfigArn: arnSchema.optional(),
    /** Encrypts the deployment package. */
    sourceKmsKeyArn: arnSchema.optional(),
    durable: durableSchema.optional(),
    /** One execution environment per tenant; cannot change later. */
    isTenantIsolated: z.boolean().optional(),
    capacityProviderArn: arnSchema.optional(),
  })
  .refine((input) => !(input.isTenantIsolated && input.functionUrl), {
    message: 'A function with tenant isolation cannot have a function URL',
  })
  .refine((input) => !input.durable || isPythonRuntime(input.runtime), {
    message: 'The emulator has the durable execution SDK for Python runtimes only',
  })
  .refine((input) => !(input.durable && input.blueprintId), {
    message: 'A blueprint has no durable execution code',
  })
  .refine((input) => !(input.capacityProviderArn && input.vpc), {
    message: 'A function on a capacity provider uses the VPC of the provider',
  });

export type CreateFunctionInput = z.infer<typeof createFunctionSchema>;
