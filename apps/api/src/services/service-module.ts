import type { Hono } from 'hono';
import type { AppConfig } from '../config.js';
import type { ClientFactory } from '../emulator/client-factory.js';

export interface ServiceContext {
  clients: ClientFactory;
  config: AppConfig;
}

export interface ServiceInstance {
  /** Mounted at /api/<id>. */
  routes: Hono;
  /** The number shown on the dashboard card, for example the number of buckets. */
  countResources: () => Promise<number>;
}

export interface ServiceModule {
  /** URL segment and dashboard id; must match the web registry entry. */
  id: string;
  name: string;
  /** Plural label for the dashboard count, for example "Buckets". */
  resourceLabel: string;
  /** Called once per app. Build clients with context.clients.provider, not eagerly. */
  create(context: ServiceContext): ServiceInstance;
}
