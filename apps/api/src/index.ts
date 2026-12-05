import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const app = createApp(config);

serve({ fetch: app.fetch, port: config.apiPort, hostname: config.apiHost }, (address) => {
  console.log(`Playground API listening on http://${config.apiHost}:${address.port}`);
  console.log(`Emulator endpoint: ${config.emulatorEndpoint}`);
});
