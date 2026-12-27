import { createHash, createHmac } from 'node:crypto';
import https from 'node:https';
import { setTimeout as sleep } from 'node:timers/promises';
import { loadConfig } from '../../config.js';
import { EmulatorConnection } from '../../emulator/connection.js';

/**
 * A sender for live tests. Cognito sends with an identity only when Amazon SES has verified it and
 * its policy allows Cognito. Playground has no SES pages, so there is no SDK client to make one:
 * this signs the few requests to the query API of Amazon SES itself.
 */

const SES_SIGNING_NAME = 'ses';
const SES_API_VERSION = '2010-12-01';
const FORM_CONTENT_TYPE = 'application/x-www-form-urlencoded; charset=utf-8';
const SIGNED_HEADERS = 'content-type;host;x-amz-date';
const COGNITO_EMAIL_PRINCIPAL = 'email.cognito-idp.amazonaws.com';
/** An address verifies itself some seconds after the request. */
const VERIFICATION_TIMEOUT_MS = 15_000;
const VERIFICATION_POLL_MS = 250;

function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

function hmac(key: string | Buffer, text: string): Buffer {
  return createHmac('sha256', key).update(text).digest();
}

async function callSes(action: string, parameters: Record<string, string>): Promise<string> {
  const { emulatorEndpoint, region } = loadConfig();
  const { credentials, httpsAgent } = new EmulatorConnection(loadConfig()).getSession();
  const { host } = new URL(emulatorEndpoint);
  const body = new URLSearchParams({
    Action: action,
    Version: SES_API_VERSION,
    ...parameters,
  }).toString();
  const timestamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  const date = timestamp.slice(0, 'YYYYMMDD'.length);
  const scope = `${date}/${region}/${SES_SIGNING_NAME}/aws4_request`;
  const canonicalRequest = [
    'POST',
    '/',
    '',
    `content-type:${FORM_CONTENT_TYPE}`,
    `host:${host}`,
    `x-amz-date:${timestamp}`,
    '',
    SIGNED_HEADERS,
    sha256(body),
  ].join('\n');
  const signingKey = [date, region, SES_SIGNING_NAME, 'aws4_request'].reduce<string | Buffer>(
    hmac,
    `AWS4${credentials.secretAccessKey}`,
  );
  const stringToSign = ['AWS4-HMAC-SHA256', timestamp, scope, sha256(canonicalRequest)].join('\n');
  const signature = hmac(signingKey, stringToSign).toString('hex');
  const authorization = `AWS4-HMAC-SHA256 Credential=${credentials.accessKeyId}/${scope}, SignedHeaders=${SIGNED_HEADERS}, Signature=${signature}`;

  return new Promise((resolve, reject) => {
    const request = https.request(
      emulatorEndpoint,
      {
        method: 'POST',
        agent: httpsAgent,
        headers: {
          'Content-Type': FORM_CONTENT_TYPE,
          'X-Amz-Date': timestamp,
          Authorization: authorization,
        },
      },
      (response) => {
        let text = '';
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => (text += chunk));
        response.on('end', () => {
          if (response.statusCode === 200) resolve(text);
          else reject(new Error(`${action} answered ${response.statusCode}: ${text}`));
        });
      },
    );
    request.on('error', reject);
    request.end(body);
  });
}

async function waitUntilVerified(address: string): Promise<void> {
  const deadline = Date.now() + VERIFICATION_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const answer = await callSes('GetIdentityVerificationAttributes', {
      'Identities.member.1': address,
    });
    if (answer.includes('<VerificationStatus>Success</VerificationStatus>')) return;
    await sleep(VERIFICATION_POLL_MS);
  }
  throw new Error(`Amazon SES did not verify ${address}.`);
}

/** Answers the ARN of the new identity. */
export async function createSesIdentity(address: string): Promise<string> {
  const arn = `arn:aws:ses:${loadConfig().region}:000000000000:identity/${address}`;
  await callSes('VerifyEmailIdentity', { EmailAddress: address });
  await callSes('PutIdentityPolicy', {
    Identity: address,
    PolicyName: 'cognito',
    Policy: JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { Service: COGNITO_EMAIL_PRINCIPAL },
          Action: ['ses:SendEmail', 'ses:SendRawEmail'],
          Resource: arn,
        },
      ],
    }),
  });
  await waitUntilVerified(address);
  return arn;
}

export async function deleteSesIdentity(address: string): Promise<void> {
  await callSes('DeleteIdentity', { Identity: address });
}
