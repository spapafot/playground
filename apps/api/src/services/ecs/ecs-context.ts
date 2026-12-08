import type { EC2Client } from '@aws-sdk/client-ec2';
import type { ECSClient } from '@aws-sdk/client-ecs';
import type { Hono } from 'hono';

/**
 * What every ECS area router receives. Each getter returns a client that is rebuilt after an
 * emulator restart, so call it per request instead of keeping the result.
 */
export interface EcsContext {
  ecs: () => ECSClient;
  /** Subnets and security groups for the awsvpc network settings of tasks and services. */
  ec2: () => EC2Client;
  /** The one Region the emulator serves, for example us-east-1. */
  region: string;
}

/** The signature of every routes.ts under ecs/<area>/; each defines its full paths. */
export type EcsAreaRoutes = (context: EcsContext) => Hono;
