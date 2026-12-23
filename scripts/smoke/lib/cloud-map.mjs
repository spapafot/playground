// Deletes what the ECS smoke scripts make in AWS Cloud Map. The console makes namespaces for
// Service Connect and service discovery, but has no page that deletes them.
import {
  DeleteNamespaceCommand,
  DeleteServiceCommand,
  ListNamespacesCommand,
  ListServicesCommand,
  ServiceDiscoveryClient,
} from '@aws-sdk/client-servicediscovery';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { readFileSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';

const REGION = 'us-east-1';
const ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const sessionDirectory = path.join(
  process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
  new URL(ENDPOINT).port,
);

function createClient() {
  const text = readFileSync(path.join(sessionDirectory, 'emulator_credentials'), 'utf8');
  const value = (key) => text.match(new RegExp(`${key}\\s*=\\s*(.+)`))?.[1]?.trim() ?? '';
  const httpsAgent = new https.Agent({ ca: readFileSync(path.join(sessionDirectory, 'ca.pem')) });
  return new ServiceDiscoveryClient({
    endpoint: ENDPOINT,
    region: REGION,
    credentials: {
      accessKeyId: value('aws_access_key_id'),
      secretAccessKey: value('aws_secret_access_key'),
    },
    requestHandler: new NodeHttpHandler({ httpsAgent }),
    disableHostPrefix: true,
  });
}

/** Deletes the namespaces with these names, and the services in them. */
export async function deleteNamespaces(names) {
  const client = createClient();
  const { Namespaces: namespaces = [] } = await client.send(new ListNamespacesCommand({}));
  for (const { Id: id } of namespaces.filter(({ Name }) => names.includes(Name))) {
    const { Services: services = [] } = await client.send(
      new ListServicesCommand({
        Filters: [{ Name: 'NAMESPACE_ID', Values: [id], Condition: 'EQ' }],
      }),
    );
    for (const service of services) {
      await client.send(new DeleteServiceCommand({ Id: service.Id }));
    }
    await client.send(new DeleteNamespaceCommand({ Id: id }));
  }
}
