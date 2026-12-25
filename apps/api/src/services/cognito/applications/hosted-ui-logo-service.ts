import {
  type CognitoIdentityProviderClient,
  GetUICustomizationCommand,
  SetUICustomizationCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import type { NodeHttpHandler } from '@smithy/node-http-handler';
import { isHttpSuccess, sendToEmulator } from '../emulator-http.js';

/** The customization of every app client; a client's own one is not part of the console. */
const ALL_CLIENTS = 'ALL';

export interface EmulatorAccess {
  http: NodeHttpHandler;
  endpoint: string;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

export type LogoContentType = 'image/png' | 'image/jpeg';

/** Read from the bytes, so the API never answers a logo as something that a browser can run. */
export function logoContentType(image: Buffer): LogoContentType | null {
  if (image.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) return 'image/png';
  if (image.subarray(0, JPEG_SIGNATURE.length).equals(JPEG_SIGNATURE)) return 'image/jpeg';
  return null;
}

/**
 * The logo of the classic hosted UI, or null without one. A browser cannot load it from its own
 * URL: that is an address of the emulator, whose certificate only the API trusts.
 */
export async function getHostedUiLogo(
  client: CognitoIdentityProviderClient,
  emulator: EmulatorAccess,
  userPoolId: string,
): Promise<Buffer | null> {
  const { UICustomization } = await client.send(
    new GetUICustomizationCommand({ UserPoolId: userPoolId, ClientId: ALL_CLIENTS }),
  );
  if (!UICustomization?.ImageUrl) return null;
  // The path only: the emulator can name another of its addresses than the one in use here
  const url = new URL(new URL(UICustomization.ImageUrl).pathname, emulator.endpoint).toString();
  const { statusCode, body } = await sendToEmulator(emulator.http, emulator.endpoint, {
    method: 'GET',
    url,
  });
  if (!isHttpSuccess(statusCode)) {
    throw new Error(`The logo of the hosted UI answered HTTP ${statusCode}.`);
  }
  return body;
}

/** SetUICustomization keeps the CSS when the request has none. */
export async function setHostedUiLogo(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  image: Buffer,
): Promise<void> {
  await client.send(
    new SetUICustomizationCommand({
      UserPoolId: userPoolId,
      ClientId: ALL_CLIENTS,
      ImageFile: image,
    }),
  );
}

/** An empty file takes the logo away. */
export async function deleteHostedUiLogo(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<void> {
  await setHostedUiLogo(client, userPoolId, Buffer.alloc(0));
}
