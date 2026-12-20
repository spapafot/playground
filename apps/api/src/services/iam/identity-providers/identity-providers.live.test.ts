import { generateKeyPairSync } from 'node:crypto';
import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type {
  IdentityProviderSummary,
  OidcProviderDetail,
  SamlProviderDetail,
} from './identity-providers-service.js';

const app = liveApp();
const ACCOUNT_ID = '000000000000';

/** IAM refuses metadata under 1000 characters, so the certificate is padded. */
function samlMetadata(entityId: string): string {
  const certificate = 'MIIC'.padEnd(1200, 'A');
  return (
    `<?xml version="1.0" encoding="UTF-8"?><md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${entityId}">` +
    '<md:IDPSSODescriptor protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">' +
    '<md:KeyDescriptor use="signing"><ds:KeyInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#">' +
    `<ds:X509Data><ds:X509Certificate>${certificate}</ds:X509Certificate></ds:X509Data>` +
    '</ds:KeyInfo></md:KeyDescriptor><md:SingleSignOnService ' +
    'Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" Location="https://idp.example.com/sso"/>' +
    '</md:IDPSSODescriptor></md:EntityDescriptor>'
  );
}

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/iam${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function providerPath(arn: string, suffix = ''): string {
  return `/identity-providers/${encodeURIComponent(arn)}${suffix}`;
}

async function readProvider<Detail>(arn: string): Promise<Detail> {
  const response = await send(providerPath(arn));
  expect(response.status).toBe(200);
  return ((await response.json()) as { identityProvider: Detail }).identityProvider;
}

describeLive('IAM identity providers against the emulator', () => {
  const samlName = uniqueName('lc-iam-saml');
  const oidcHost = `${uniqueName('lc-iam-oidc')}.example.com`;
  const samlArn = `arn:aws:iam::${ACCOUNT_ID}:saml-provider/${samlName}`;
  const oidcArn = `arn:aws:iam::${ACCOUNT_ID}:oidc-provider/${oidcHost}`;

  afterAll(async () => {
    await send(providerPath(samlArn), 'DELETE');
    await send(providerPath(oidcArn), 'DELETE');
  });

  it('should create a SAML provider, replace its metadata, keys and tags', async () => {
    const created = await send('/identity-providers/saml', 'POST', {
      name: samlName,
      metadataDocument: samlMetadata('https://idp.example.com/a'),
      tags: { team: 'a' },
    });
    expect(created.status).toBe(201);
    expect(await created.json()).toEqual({ arn: samlArn });

    const duplicate = await send('/identity-providers/saml', 'POST', {
      name: samlName,
      metadataDocument: samlMetadata('https://idp.example.com/a'),
    });
    expect(duplicate.status).toBe(409);

    const replaced = await send(providerPath(samlArn, '/metadata'), 'PUT', {
      metadataDocument: samlMetadata('https://idp.example.com/b'),
    });
    expect(replaced.status).toBe(204);
    // Required needs a private key to decrypt the assertions with
    const refused = await send(providerPath(samlArn, '/encryption'), 'PATCH', {
      assertionEncryptionMode: 'Required',
    });
    expect(refused.status).toBe(400);
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const encryption = await send(providerPath(samlArn, '/encryption'), 'PATCH', {
      addPrivateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
      assertionEncryptionMode: 'Required',
    });
    expect(encryption.status).toBe(204);
    expect((await send(providerPath(samlArn, '/tags'), 'PUT', { tags: { env: 'b' } })).status).toBe(
      204,
    );

    const provider = await readProvider<SamlProviderDetail>(samlArn);
    expect(provider).toMatchObject({
      type: 'SAML',
      name: samlName,
      assertionEncryptionMode: 'Required',
      tags: { env: 'b' },
    });
    expect(provider.privateKeys).toHaveLength(1);
    expect(provider.metadataDocument).toContain('https://idp.example.com/b');
  });

  it('should create an OIDC provider and change its audiences and thumbprints', async () => {
    const created = await send('/identity-providers/oidc', 'POST', {
      url: `https://${oidcHost}`,
      audiences: ['app-1'],
    });
    expect(created.status).toBe(201);

    expect(
      (await send(providerPath(oidcArn, '/audiences'), 'POST', { audience: 'app-2' })).status,
    ).toBe(204);
    expect((await send(providerPath(oidcArn, '/audiences/app-1'), 'DELETE')).status).toBe(204);
    const thumbprint = 'b'.repeat(40);
    expect(
      (await send(providerPath(oidcArn, '/thumbprints'), 'PUT', { thumbprints: [thumbprint] }))
        .status,
    ).toBe(204);

    const provider = await readProvider<OidcProviderDetail>(oidcArn);
    expect(provider).toMatchObject({
      type: 'OIDC',
      url: `https://${oidcHost}`,
      audiences: ['app-2'],
      thumbprints: [thumbprint],
    });

    const list = (await (await send('/identity-providers')).json()) as {
      identityProviders: IdentityProviderSummary[];
    };
    expect(list.identityProviders.map((entry) => entry.arn)).toContain(oidcArn);
  });

  it('should answer 404 for a deleted provider', async () => {
    const name = uniqueName('lc-iam-gone');
    const arn = `arn:aws:iam::${ACCOUNT_ID}:oidc-provider/${name}.example.com`;
    await send('/identity-providers/oidc', 'POST', {
      url: `https://${name}.example.com`,
      audiences: ['app'],
    });

    expect((await send(providerPath(arn), 'DELETE')).status).toBe(204);
    expect((await send(providerPath(arn))).status).toBe(404);
  });
});
