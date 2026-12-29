// Certificates for the pages that take one from AWS Certificate Manager. This calls the emulator with
// its own credentials, so these scripts don't depend on Playground's Certificate Manager.
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { ACMClient, DeleteCertificateCommand, ImportCertificateCommand } from '@aws-sdk/client-acm';
import { NodeHttpHandler } from '@smithy/node-http-handler';

import { createTestDomainCertificate } from '../../../apps/api/src/services/apigateway/domain-names/test-domain-certificate.ts';

const EMULATOR_ENDPOINT = process.env.EMULATOR_ENDPOINT ?? 'https://127.0.0.1:9297';
const REGION = 'us-east-1';

function createAcmClient() {
  const directory = path.join(
    process.env.EMULATOR_DIR ?? path.join(os.homedir(), '.aws', 'emulator'),
    new URL(EMULATOR_ENDPOINT).port,
  );
  const credentials = readFileSync(path.join(directory, 'emulator_credentials'), 'utf8');
  const read = (key) => new RegExp(`^\\s*${key}\\s*=\\s*(\\S+)`, 'm').exec(credentials)?.[1];
  return new ACMClient({
    endpoint: EMULATOR_ENDPOINT,
    region: REGION,
    credentials: {
      accessKeyId: read('aws_access_key_id'),
      secretAccessKey: read('aws_secret_access_key'),
      sessionToken: read('aws_session_token'),
    },
    requestHandler: new NodeHttpHandler({
      httpsAgent: { ca: readFileSync(path.join(directory, 'ca.pem')) },
    }),
  });
}

/** Imports a self-signed certificate, which is issued at once, and returns its ARN. */
export async function importCertificate(domainName) {
  const { certificate, privateKey } = createTestDomainCertificate(domainName);
  const { CertificateArn } = await createAcmClient().send(
    new ImportCertificateCommand({
      Certificate: Buffer.from(certificate),
      PrivateKey: Buffer.from(privateKey),
    }),
  );
  return CertificateArn;
}

export async function deleteCertificate(certificateArn) {
  await createAcmClient().send(new DeleteCertificateCommand({ CertificateArn: certificateArn }));
}
