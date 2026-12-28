import type { CognitoIdentityClient } from '@aws-sdk/client-cognito-identity';
import {
  CognitoIdentityProviderClient,
  CreateUserPoolDomainCommand,
  SetUICustomizationCommand,
  UpdateManagedLoginBrandingCommand,
  UpdateUserPoolDomainCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { LambdaClient } from '@aws-sdk/client-lambda';
import type { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { NodeHttpHandler } from '@smithy/node-http-handler';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CognitoContext } from '../cognito-context.js';
import { createApplicationsRoutes } from './routes.js';

const POOL_PATH = '/user-pools/us-east-1_abc123';
const STYLE_PATH = `${POOL_PATH}/managed-login/styles/1b9655a0-8617-4b13-9d5e-265548fc8835`;
const LOGO_PATH = `${POOL_PATH}/managed-login/ui-customization/logo`;
const CERTIFICATE_ARN = 'arn:aws:acm:us-east-1:000000000000:certificate/one';
const PNG_BASE64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d]).toString('base64');

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const cognito = new CognitoIdentityProviderClient({ region: 'us-east-1' });

async function send(method: string, path: string, body: unknown): Promise<number> {
  const context: CognitoContext = {
    cognito: () => cognito,
    cognitoIdentity: () => ({}) as CognitoIdentityClient,
    iam: () => ({}) as IAMClient,
    lambda: () => ({}) as LambdaClient,
    wafv2: () => ({}) as WAFV2Client,
    emulatorHttp: () => ({}) as NodeHttpHandler,
    emulatorEndpoint: 'https://127.0.0.1:9297',
  };
  const response = await createApplicationsRoutes(context).request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return response.status;
}

beforeEach(() => {
  cognitoMock.reset();
  cognitoMock.onAnyCommand().resolves({});
});

describe('custom domain routes', () => {
  const input = {
    domain: 'auth.example.com',
    certificateArn: CERTIFICATE_ARN,
    managedLoginVersion: 2,
  };

  it.each([
    ['a prefix', { ...input, domain: 'auth' }],
    ['uppercase letters', { ...input, domain: 'Auth.example.com' }],
    ['a label that ends with a hyphen', { ...input, domain: 'auth-.example.com' }],
    ['a name over 63 characters', { ...input, domain: `${'a'.repeat(52)}.example.com` }],
    [
      'a certificate of another Region',
      { ...input, certificateArn: CERTIFICATE_ARN.replace('us-east-1', 'eu-west-1') },
    ],
  ])('should refuse %s without calling Cognito', async (_case, body) => {
    expect(await send('POST', `${POOL_PATH}/custom-domain`, body)).toBe(400);
    expect(cognitoMock.commandCalls(CreateUserPoolDomainCommand)).toHaveLength(0);
  });

  it('should refuse an update without a change', async () => {
    expect(await send('PATCH', `${POOL_PATH}/custom-domain`, {})).toBe(400);
    expect(cognitoMock.commandCalls(UpdateUserPoolDomainCommand)).toHaveLength(0);
  });
});

describe('hosted UI logo routes', () => {
  it('should save a PNG', async () => {
    expect(await send('PUT', LOGO_PATH, { image: PNG_BASE64 })).toBe(204);
    expect(cognitoMock.commandCalls(SetUICustomizationCommand)).toHaveLength(1);
  });

  it.each([
    ['a file of another type', Buffer.from('<svg/>').toString('base64')],
    ['text that is not base64', 'not base64!'],
    ['an empty file', ''],
  ])('should refuse %s without calling Cognito', async (_case, image) => {
    expect(await send('PUT', LOGO_PATH, { image })).toBe(400);
    expect(cognitoMock.commandCalls(SetUICustomizationCommand)).toHaveLength(0);
  });
});

describe('style editor routes', () => {
  it('should save the image of a category and color mode', async () => {
    const image = { extension: 'PNG', image: PNG_BASE64 };

    expect(await send('PUT', `${STYLE_PATH}/assets/FORM_LOGO/DARK`, image)).toBe(204);
    expect(
      cognitoMock.commandCalls(UpdateManagedLoginBrandingCommand)[0]?.args[0].input.Assets,
    ).toMatchObject([{ Category: 'FORM_LOGO', ColorMode: 'DARK', Extension: 'PNG' }]);
  });

  it.each([
    [
      'an unknown image category',
      'PUT',
      '/assets/BANNER/DARK',
      { extension: 'PNG', image: 'AQID' },
    ],
    ['an unknown file type', 'PUT', '/assets/FORM_LOGO/DARK', { extension: 'GIF', image: 'AQID' }],
    ['a save without settings', 'PATCH', '', { settings: {} }],
    ['a name of blanks', 'PUT', '/name', { name: '  ' }],
    ['a name with other characters', 'PUT', '/name', { name: 'Blue/green' }],
    ['an assignment without an app client', 'POST', '/app-clients', { clientIds: [] }],
    ['a removal without an app client', 'POST', '/app-clients/remove', { clientIds: [] }],
  ])('should refuse %s without calling Cognito', async (_case, method, path, body) => {
    expect(await send(method, `${STYLE_PATH}${path}`, body)).toBe(400);
    expect(cognitoMock.calls()).toHaveLength(0);
  });
});
