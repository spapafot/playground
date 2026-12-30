// The Kinesis client of the smoke scripts: an application writes the records, not Playground.
import { KinesisClient } from '@aws-sdk/client-kinesis';

import { createEmulatorEc2Client } from './emulator-clients.mjs';

/** The same endpoint, credentials and certificate as the other clients of the smoke scripts. */
export function createKinesisClient() {
  const { endpoint, region, credentials, requestHandler } = createEmulatorEc2Client().config;
  return new KinesisClient({ endpoint, region, credentials, requestHandler });
}
