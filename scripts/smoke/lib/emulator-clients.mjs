// SDK clients for smoke scripts that need resources Playground's own API cannot make.
import { readFileSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { EC2Client } from '@aws-sdk/client-ec2';
import { ECRClient } from '@aws-sdk/client-ecr';
import { NodeHttpHandler } from '@smithy/node-http-handler';

const EMULATOR_ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const REGION = 'us-east-1';

function readCredentials(directory) {
  const lines = readFileSync(path.join(directory, 'emulator_credentials'), 'utf8').split(/\r?\n/);
  const value = (key) =>
    lines
      .find((line) => line.trim().startsWith(key))
      ?.split('=')[1]
      ?.trim();
  return {
    accessKeyId: value('aws_access_key_id'),
    secretAccessKey: value('aws_secret_access_key'),
  };
}

function clientSettings() {
  const directory = path.join(
    process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
    new URL(EMULATOR_ENDPOINT).port,
  );
  const httpsAgent = new https.Agent({ ca: readFileSync(path.join(directory, 'ca.pem')) });
  return {
    endpoint: EMULATOR_ENDPOINT,
    region: REGION,
    credentials: readCredentials(directory),
    requestHandler: new NodeHttpHandler({ httpsAgent }),
    disableHostPrefix: true,
  };
}

export function createEmulatorEc2Client() {
  return new EC2Client(clientSettings());
}

export function createEmulatorEcrClient() {
  return new ECRClient(clientSettings());
}
