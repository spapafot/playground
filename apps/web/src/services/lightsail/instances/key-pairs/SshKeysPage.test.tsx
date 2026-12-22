import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { catalogRoutes } from '../../lightsail-test-data';
import { testKeyPair } from '../instances-test-data';

const KEY_PAIRS_API = '/api/lightsail/key-pairs';
const PEM = '-----BEGIN RSA PRIVATE KEY-----\nMIIE\n-----END RSA PRIVATE KEY-----';
const SSH_RSA_LINE = 'ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQCPbG6875Flvb me@laptop';

const defaultKey = testKeyPair({
  name: 'LightsailDefaultKeyPair',
  isDefault: true,
  fingerprint: '1a:64',
});
const deployKey = testKeyPair({ name: 'lc-ls-deploy' });
const downloads: Array<{ fileName: string; blob: Blob }> = [];

beforeEach(() => {
  downloads.length = 0;
  const blobs = new Map<string, Blob>();
  URL.createObjectURL = (blob: Blob | MediaSource) => {
    const url = `blob:key-${blobs.size}`;
    blobs.set(url, blob as Blob);
    return url;
  };
  URL.revokeObjectURL = () => undefined;
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const blob = blobs.get(this.getAttribute('href') ?? '');
    if (blob) downloads.push({ fileName: this.download, blob });
  });
});

afterEach(() => {
  Reflect.deleteProperty(URL, 'createObjectURL');
  Reflect.deleteProperty(URL, 'revokeObjectURL');
});

describe('SshKeysPage', () => {
  it('should list the key pairs with the default one marked', async () => {
    // Arrange
    mockApi({ ...catalogRoutes, [KEY_PAIRS_API]: { body: { keyPairs: [defaultKey, deployKey] } } });

    // Act
    renderApp('/lightsail/instances/ssh-keys');

    // Assert
    expect(await screen.findByText('LightsailDefaultKeyPair (default)')).toBeVisible();
    expect(screen.getByText('lc-ls-deploy')).toBeVisible();
    expect(screen.getByText(deployKey.fingerprint ?? '')).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name: /SSH keys/ })).toHaveTextContent('(2)');
  });

  it('should download the default key as the AWS file name', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...catalogRoutes,
      [KEY_PAIRS_API]: { body: { keyPairs: [] } },
      [`POST ${KEY_PAIRS_API}/default`]: { body: { keyPair: defaultKey, privateKey: PEM } },
    });
    renderApp('/lightsail/instances/ssh-keys');
    await screen.findByText('No SSH keys');

    // Act
    await user.click(screen.getByRole('button', { name: 'Download default key' }));

    // Assert
    expect(
      await screen.findByText('Downloaded the default key as LightsailDefaultKey-us-east-1.pem.'),
    ).toBeVisible();
    expect(downloads.map((download) => download.fileName)).toEqual([
      'LightsailDefaultKey-us-east-1.pem',
    ]);
  });

  it('should upload a pasted OpenSSH public key', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...catalogRoutes,
      [KEY_PAIRS_API]: { body: { keyPairs: [] } },
      [`POST ${KEY_PAIRS_API}/import`]: { status: 201, body: { keyPair: deployKey } },
    });
    renderApp('/lightsail/instances/ssh-keys');
    await user.click(await screen.findByRole('button', { name: 'Upload key' }));
    const dialog = await screen.findByRole('dialog', { name: 'Upload key' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Key pair name' }), 'lc-ls-deploy');
    await user.type(within(dialog).getByRole('textbox', { name: 'Public key' }), SSH_RSA_LINE);

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Upload' }));

    // Assert
    expect(await screen.findByText('Uploaded the key pair lc-ls-deploy.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${KEY_PAIRS_API}/import`)).toEqual([
      { keyPairName: 'lc-ls-deploy', publicKey: SSH_RSA_LINE },
    ]);
  });

  it('should refuse a public key that is not ssh-rsa before sending it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...catalogRoutes, [KEY_PAIRS_API]: { body: { keyPairs: [] } } });
    renderApp('/lightsail/instances/ssh-keys');
    await user.click(await screen.findByRole('button', { name: 'Upload key' }));
    const dialog = await screen.findByRole('dialog', { name: 'Upload key' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Key pair name' }), 'lc-ls-ed');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Public key' }),
      'ssh-ed25519 AAAAC3 me',
    );

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Upload' }));

    // Assert
    expect(
      await within(dialog).findByText(
        'Paste an ssh-rsa public key, for example the contents of id_rsa.pub.',
      ),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${KEY_PAIRS_API}/import`)).toHaveLength(0);
  });

  it('should delete the selected key pair after confirming', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const deletePath = `${KEY_PAIRS_API}/lc-ls-deploy`;
    const fetchMock = mockApi({
      ...catalogRoutes,
      [KEY_PAIRS_API]: () => ({ body: { keyPairs: isDeleted ? [] : [deployKey] } }),
      [`DELETE ${deletePath}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp('/lightsail/instances/ssh-keys');
    await user.click(await screen.findByRole('radio', { name: 'Select lc-ls-deploy' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete lc-ls-deploy?' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Deleted the key pair lc-ls-deploy.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', deletePath)).toHaveLength(1);
  });

  it('should show the error with Retry when the key pairs cannot be loaded', async () => {
    // Arrange
    mockApi({
      ...catalogRoutes,
      [KEY_PAIRS_API]: {
        status: 503,
        body: errorBody('EMULATOR_UNREACHABLE', 'Cannot reach the emulator'),
      },
    });

    // Act
    renderApp('/lightsail/instances/ssh-keys');

    // Assert
    expect(await screen.findByText('Failed to load SSH keys')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
  });
});
