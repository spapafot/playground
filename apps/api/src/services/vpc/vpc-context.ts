import type { EC2Client } from '@aws-sdk/client-ec2';
import type { Hono } from 'hono';

/**
 * What every VPC area router receives. The getter returns a client that is rebuilt after an
 * emulator restart, so call it per request instead of keeping the client.
 */
export interface VpcContext {
  ec2: () => EC2Client;
}

/** The signature of every routes.ts under vpc/<area>/; mounted at /api/vpc/<area>. */
export type VpcAreaRoutes = (context: VpcContext) => Hono;
