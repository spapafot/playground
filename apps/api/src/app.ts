import { GetCallerIdentityCommand } from '@aws-sdk/client-sts';
import { Hono } from 'hono';
import type { AppConfig } from './config.js';
import { ClientFactory } from './emulator/client-factory.js';
import { EmulatorConnection } from './emulator/connection.js';
import { toApiError } from './emulator/errors.js';
import { sessionFiles } from './emulator/session-files.js';
import { hostedSites } from './hosted-sites.js';
import { localRequestsOnly } from './local-requests.js';
import { serviceModules } from './services/index.js';

export function createApp(config: AppConfig) {
  const connection = new EmulatorConnection(config);
  const clients = new ClientFactory(config, connection);
  const services = serviceModules.map((serviceModule) => ({
    serviceModule,
    instance: serviceModule.create({ clients, config }),
  }));

  // Amplify site hosts are answered before the /api base path and its guard; the sub-app that
  // basePath returns shares this router, so the site middleware sees every path
  const app = new Hono()
    .use('*', hostedSites(config, connection))
    .basePath('/api')
    .use('*', localRequestsOnly())
    .get('/health', async (context) => {
      const base = {
        endpoint: config.emulatorEndpoint,
        region: config.region,
        caFile: sessionFiles(config.emulatorSessionDirectory).caFile,
      };
      try {
        await connection.checkHealth();
        const identity = await clients.sts().send(new GetCallerIdentityCommand({}));
        return context.json({
          ...base,
          status: 'connected' as const,
          accountId: identity.Account ?? null,
          userArn: identity.Arn ?? null,
          error: null,
        });
      } catch (error) {
        return context.json({
          ...base,
          status: 'disconnected' as const,
          accountId: null,
          userArn: null,
          error: toApiError(error).message,
        });
      }
    })
    .get('/services', async (context) => {
      const overviews = await Promise.all(
        services.map(async ({ serviceModule, instance }) => ({
          id: serviceModule.id,
          name: serviceModule.name,
          resourceLabel: serviceModule.resourceLabel,
          // A failed count must not hide the service from the dashboard
          resourceCount: await instance.countResources().catch(() => null),
        })),
      );
      return context.json({ services: overviews });
    });

  for (const { serviceModule, instance } of services) {
    app.route(`/${serviceModule.id}`, instance.routes);
  }

  app.onError((error, context) => {
    const apiError = toApiError(error);
    if (apiError.status === 500) console.error(error);
    return context.json(
      { error: { code: apiError.code, message: apiError.message } },
      apiError.status,
    );
  });

  app.notFound((context) =>
    context.json({ error: { code: 'NotFound', message: 'Route not found.' } }, 404),
  );

  return app;
}

export type AppType = ReturnType<typeof createApp>;
