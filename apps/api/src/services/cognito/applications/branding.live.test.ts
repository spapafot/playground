import {
  CognitoIdentityProviderClient,
  CreateUserPoolCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { ManagedLoginStyle } from './style-assignments-service.js';
import type { StyleDetail } from './style-editor-service.js';

const PREFIX = 'lc-cog-brand';
const CERTIFICATE_ARN =
  'arn:aws:acm:us-east-1:000000000000:certificate/11111111-1111-1111-1111-111111111111';
const OTHER_CERTIFICATE_ARN = CERTIFICATE_ARN.replace(/1$/, '2');
/** One transparent pixel. */
const LARGE_IMAGE_BYTES = 900_000;
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const SVG_BASE64 = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64');

const config = loadConfig();
const getCognito = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'live-cog-brand',
  (base) => new CognitoIdentityProviderClient(base),
);

describeLive('Cognito branding (live)', () => {
  const app = liveApp();
  let poolPath = '';

  async function send(method: string, path: string, body?: unknown) {
    const response = await app.request(`${poolPath}${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    const isJson = response.headers.get('content-type')?.includes('json');
    return {
      status: response.status,
      contentType: response.headers.get('content-type'),
      bytes,
      body: isJson ? (JSON.parse(bytes.toString('utf8')) as unknown) : null,
    };
  }

  beforeAll(async () => {
    const { UserPool } = await getCognito().send(
      new CreateUserPoolCommand({ PoolName: uniqueName(PREFIX) }),
    );
    poolPath = `/api/cognito/user-pools/${UserPool?.Id}`;
  });

  afterAll(async () => {
    await send('DELETE', '/custom-domain');
    await send('DELETE', '/domain');
    await send('DELETE', '');
  });

  it('should create, update and delete a custom domain', async () => {
    const domain = `${uniqueName('auth')}.example.com`.toLowerCase();

    const created = await send('POST', '/custom-domain', {
      domain,
      certificateArn: CERTIFICATE_ARN,
      managedLoginVersion: 2,
    });
    const newVersion = await send('PATCH', '/custom-domain', { managedLoginVersion: 1 });
    const newCertificate = await send('PATCH', '/custom-domain', {
      certificateArn: OTHER_CERTIFICATE_ARN,
    });
    const deleted = await send('DELETE', '/custom-domain');
    const after = await send('GET', '/custom-domain');

    expect(created.status).toBe(201);
    expect(created.body).toEqual({
      customDomain: {
        domain,
        certificateArn: CERTIFICATE_ARN,
        managedLoginVersion: 2,
        status: expect.any(String) as string,
        aliasTarget: expect.stringContaining('cloudfront.net') as string,
      },
    });
    expect(newVersion.body).toMatchObject({
      customDomain: { managedLoginVersion: 1, certificateArn: CERTIFICATE_ARN },
    });
    expect(newCertificate.body).toMatchObject({
      customDomain: { managedLoginVersion: 1, certificateArn: OTHER_CERTIFICATE_ARN },
    });
    expect(deleted.status).toBe(204);
    expect(after.body).toEqual({ customDomain: null });
  });

  it('should keep the logo and the CSS of the hosted UI apart', async () => {
    const css = '.banner-customizable { background-color: #262420; }';
    const customizationPath = '/managed-login/ui-customization';
    const logoPath = `${customizationPath}/logo`;
    const prefix = uniqueName(PREFIX).toLowerCase();
    await send('POST', '/domain', { prefix, managedLoginVersion: 1 });
    await send('PUT', customizationPath, { css });

    const saved = await send('PUT', logoPath, { image: PNG_BASE64 });
    const withLogo = await send('GET', customizationPath);
    const logo = await send('GET', logoPath);
    const removed = await send('DELETE', logoPath);
    const withoutLogo = await send('GET', customizationPath);
    const missing = await send('GET', logoPath);

    expect(saved.status).toBe(204);
    expect(withLogo.body).toMatchObject({ uiCustomization: { css, hasLogo: true } });
    expect(logo.contentType).toBe('image/png');
    expect(logo.bytes.toString('base64')).toBe(PNG_BASE64);
    expect(removed.status).toBe(204);
    expect(withoutLogo.body).toMatchObject({ uiCustomization: { css, hasLogo: false } });
    expect(missing.status).toBe(404);
  });

  /** The path of a new style; an app client can have only one. */
  async function createStyle(): Promise<string> {
    const client = await send('POST', '/app-clients', {
      clientName: uniqueName(PREFIX),
      generateSecret: false,
    });
    const { appClient } = client.body as { appClient: { clientId: string } };
    const created = await send('POST', '/managed-login/styles', { clientId: appClient.clientId });
    const { style } = created.body as { style: { managedLoginBrandingId: string } };
    return `/managed-login/styles/${style.managedLoginBrandingId}`;
  }

  async function readStyleAt(stylePath: string): Promise<StyleDetail> {
    return ((await send('GET', stylePath)).body as { style: StyleDetail }).style;
  }

  it('should remove an image from a style with more images than one request takes', async () => {
    // Arrange: 2 x 900 kB, over the 2 MB that Cognito takes in one request
    const stylePath = await createStyle();
    const settings = { componentClasses: { buttons: { borderRadius: 20 } } };
    await send('PATCH', stylePath, { settings });
    const largeImage = Buffer.concat([
      Buffer.from(PNG_BASE64, 'base64'),
      Buffer.alloc(LARGE_IMAGE_BYTES),
    ]).toString('base64');
    for (const category of ['FORM_LOGO', 'PAGE_BACKGROUND']) {
      await send('PUT', `${stylePath}/assets/${category}/LIGHT`, {
        extension: 'PNG',
        image: largeImage,
      });
    }
    await send('PUT', `${stylePath}/assets/PAGE_HEADER_LOGO/LIGHT`, {
      extension: 'PNG',
      image: PNG_BASE64,
    });

    // Act
    const removed = await send('DELETE', `${stylePath}/assets/PAGE_HEADER_LOGO/LIGHT`);

    // Assert
    const style = await readStyleAt(stylePath);
    expect(removed.status).toBe(204);
    expect(style.settings).toMatchObject(settings);
    const ownImages = style.assets.filter(({ image }) => image !== null);
    expect(ownImages.map(({ category }) => category).sort()).toEqual([
      'FORM_LOGO',
      'PAGE_BACKGROUND',
    ]);
    expect(ownImages.every(({ image }) => image === largeImage)).toBe(true);
  });

  it('should change the settings and images of a style one by one', async () => {
    const stylePath = await createStyle();
    const readStyle = () => readStyleAt(stylePath);
    const ownImages = (detail: StyleDetail) =>
      detail.assets
        .filter((asset) => asset.image !== null)
        .map(({ category, colorMode, extension, resourceId }) =>
          [category, colorMode, extension, resourceId].filter(Boolean).join(' '),
        )
        .sort();

    const provided = await readStyle();
    await send('PATCH', stylePath, {
      settings: { componentClasses: { buttons: { borderRadius: 20 } } },
    });
    await send('PATCH', stylePath, {
      settings: { categories: { form: { displayGraphics: false } } },
    });
    await send('PUT', `${stylePath}/assets/FORM_LOGO/LIGHT`, {
      extension: 'SVG',
      image: SVG_BASE64,
    });
    await send('PUT', `${stylePath}/assets/PAGE_BACKGROUND/DARK`, {
      extension: 'PNG',
      image: PNG_BASE64,
    });
    for (const resourceId of ['Google', 'Facebook']) {
      await send('PUT', `${stylePath}/assets/IDP_BUTTON_ICON/LIGHT?resourceId=${resourceId}`, {
        extension: 'SVG',
        image: SVG_BASE64,
      });
    }
    const changed = await readStyle();
    const removed = await send('DELETE', `${stylePath}/assets/FORM_LOGO/LIGHT`);
    await send('DELETE', `${stylePath}/assets/IDP_BUTTON_ICON/LIGHT?resourceId=Google`);
    const withoutLogo = await readStyle();
    const reset = await send('POST', `${stylePath}/reset`);
    const afterReset = await readStyle();

    expect(provided.useCognitoProvidedValues).toBe(true);
    expect(ownImages(provided)).toEqual([]);
    expect(changed.settings).toMatchObject({
      componentClasses: { buttons: { borderRadius: 20 }, input: { borderRadius: 8 } },
      categories: { form: { displayGraphics: false } },
    });
    expect(ownImages(changed)).toEqual([
      'FORM_LOGO LIGHT SVG',
      'IDP_BUTTON_ICON LIGHT SVG Facebook',
      'IDP_BUTTON_ICON LIGHT SVG Google',
      'PAGE_BACKGROUND DARK PNG',
    ]);
    expect(removed.status).toBe(204);
    expect(ownImages(withoutLogo)).toEqual([
      'IDP_BUTTON_ICON LIGHT SVG Facebook',
      'PAGE_BACKGROUND DARK PNG',
    ]);
    expect(withoutLogo.settings).toEqual(changed.settings);
    expect(reset.status).toBe(204);
    expect(afterReset.settings).toEqual(provided.settings);
    expect(ownImages(afterReset)).toEqual([]);
  });

  it('should name a style and move app clients to it and away', async () => {
    const createClient = async () => {
      const created = await send('POST', '/app-clients', {
        clientName: uniqueName(PREFIX),
        generateSecret: false,
      });
      return (created.body as { appClient: { clientId: string } }).appClient.clientId;
    };
    const assignedTo = async (stylePath: string) =>
      (await readStyleAt(stylePath)).appClients.map(({ clientId }) => clientId).sort();
    const [stylePath, otherPath, newClient] = await Promise.all([
      createStyle(),
      createStyle(),
      createClient(),
    ]);
    const [ownClient = ''] = await assignedTo(stylePath);
    const [otherClient = ''] = await assignedTo(otherPath);

    const renamed = await send('PUT', `${stylePath}/name`, { name: 'Blue style' });
    const assigned = await send('POST', `${stylePath}/app-clients`, {
      clientIds: [newClient, otherClient],
    });
    const assignedClients = await assignedTo(stylePath);
    const listed = (await send('GET', '/managed-login/styles')).body as {
      styles: ManagedLoginStyle[];
    };
    const unassigned = await send('POST', `${stylePath}/app-clients/remove`, {
      clientIds: [ownClient],
    });

    expect(renamed.status).toBe(204);
    expect(await readStyleAt(stylePath)).toMatchObject({
      name: 'Blue style',
      useCognitoProvidedValues: true,
    });
    expect(assigned.status).toBe(204);
    expect(assignedClients).toEqual([ownClient, newClient, otherClient].sort());
    expect(
      listed.styles.find(({ managedLoginBrandingId }) => otherPath.endsWith(managedLoginBrandingId))
        ?.appClients,
    ).toEqual([]);
    expect(unassigned.status).toBe(204);
    expect(await assignedTo(stylePath)).toEqual([newClient, otherClient].sort());
  });
});
