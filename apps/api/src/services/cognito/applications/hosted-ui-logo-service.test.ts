import { Readable } from 'node:stream';
import {
  CognitoIdentityProviderClient,
  GetUICustomizationCommand,
  SetUICustomizationCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import type { NodeHttpHandler } from '@smithy/node-http-handler';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deleteHostedUiLogo,
  getHostedUiLogo,
  logoContentType,
  setHostedUiLogo,
} from './hosted-ui-logo-service.js';

const POOL_ID = 'us-east-1_abc123';
const LOGO_PATH = `/${POOL_ID}/ALL/assets/login_logo.png`;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });

function createEmulator(statusCode = 200) {
  const handle = vi.fn().mockResolvedValue({
    response: { statusCode, headers: {}, body: Readable.from([PNG]) },
  });
  return {
    handle,
    emulator: {
      http: { handle } as unknown as NodeHttpHandler,
      endpoint: 'https://localhost:9297',
    },
  };
}

beforeEach(() => {
  cognitoMock.reset();
});

describe('getHostedUiLogo', () => {
  it('should load the logo from the emulator address that the API uses', async () => {
    const { handle, emulator } = createEmulator();
    cognitoMock
      .on(GetUICustomizationCommand)
      .resolves({ UICustomization: { ImageUrl: `https://127.0.0.1:9297${LOGO_PATH}` } });

    const logo = await getHostedUiLogo(client, emulator, POOL_ID);

    expect(logo).toEqual(PNG);
    expect(handle.mock.calls[0]?.[0]).toMatchObject({
      method: 'GET',
      hostname: 'localhost',
      path: LOGO_PATH,
    });
  });

  it('should answer null without asking for an image when there is no logo', async () => {
    const { handle, emulator } = createEmulator();
    cognitoMock.on(GetUICustomizationCommand).resolves({ UICustomization: { CSS: '' } });

    expect(await getHostedUiLogo(client, emulator, POOL_ID)).toBeNull();
    expect(handle).not.toHaveBeenCalled();
  });

  it('should fail when the emulator does not answer the image', async () => {
    const { emulator } = createEmulator(404);
    cognitoMock
      .on(GetUICustomizationCommand)
      .resolves({ UICustomization: { ImageUrl: `https://127.0.0.1:9297${LOGO_PATH}` } });

    await expect(getHostedUiLogo(client, emulator, POOL_ID)).rejects.toThrow('HTTP 404');
  });
});

describe('setHostedUiLogo', () => {
  it('should send the image without the CSS, which stays as it is', async () => {
    cognitoMock.on(SetUICustomizationCommand).resolves({});

    await setHostedUiLogo(client, POOL_ID, PNG);

    expect(cognitoMock.commandCalls(SetUICustomizationCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      ClientId: 'ALL',
      ImageFile: PNG,
    });
  });
});

describe('deleteHostedUiLogo', () => {
  it('should send an empty image', async () => {
    cognitoMock.on(SetUICustomizationCommand).resolves({});

    await deleteHostedUiLogo(client, POOL_ID);

    expect(
      cognitoMock.commandCalls(SetUICustomizationCommand)[0]?.args[0].input.ImageFile,
    ).toHaveLength(0);
  });
});

describe('logoContentType', () => {
  it.each([
    ['a PNG', PNG, 'image/png'],
    ['a JPEG', Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg'],
    ['an SVG', Buffer.from('<svg/>'), null],
    ['an empty file', Buffer.alloc(0), null],
  ])('should read the type of %s from its bytes', (_case, image, expected) => {
    expect(logoContentType(image)).toBe(expected);
  });
});
