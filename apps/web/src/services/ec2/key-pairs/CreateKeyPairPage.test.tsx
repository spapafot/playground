import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';

const KEY_PAIRS_API = '/api/ec2/key-pairs';
const PRIVATE_KEY = 'PuTTY-User-Key-File-2: ssh-ed25519\nEncryption: none';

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
  // jsdom has no object URLs; the stubs above stand in for them in this file only
  Reflect.deleteProperty(URL, 'createObjectURL');
  Reflect.deleteProperty(URL, 'revokeObjectURL');
});

describe('CreateKeyPairPage', () => {
  it('should create an ED25519 .ppk key pair and download its private key', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${KEY_PAIRS_API}`]: {
        status: 201,
        body: {
          keyPair: {
            keyPairId: 'key-0a',
            keyName: 'deploy',
            keyFingerprint: 'SHA256:abc',
            keyMaterial: PRIVATE_KEY,
          },
        },
      },
      [KEY_PAIRS_API]: { body: { keyPairs: [] } },
    });
    renderApp(ec2Paths.createKeyPair);
    await user.type(await screen.findByPlaceholderText('Enter key pair name'), 'deploy');
    await user.click(screen.getByRole('radio', { name: 'ED25519' }));
    await user.click(screen.getByRole('radio', { name: /\.ppk/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create key pair' }));

    // Assert
    expect(
      await screen.findByText(
        'Successfully created key pair deploy. The private key file was downloaded.',
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', KEY_PAIRS_API)).toEqual([
      { keyName: 'deploy', keyType: 'ed25519', keyFormat: 'ppk', tags: [] },
    ]);
    expect(downloads.map((download) => download.fileName)).toEqual(['deploy.ppk']);
    expect(await downloads[0]?.blob.text()).toBe(PRIVATE_KEY);
  });

  it('should refuse a name with a leading space before calling the API', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp(ec2Paths.createKeyPair);
    await user.type(await screen.findByPlaceholderText('Enter key pair name'), ' deploy');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create key pair' }));

    // Assert
    expect(
      await screen.findByText("The name can't have leading or trailing spaces."),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', KEY_PAIRS_API)).toEqual([]);
  });

  it('should show the emulator message for a duplicate name and download nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`POST ${KEY_PAIRS_API}`]: {
        status: 409,
        body: errorBody('InvalidKeyPair.Duplicate', 'The keypair already exists'),
      },
    });
    renderApp(ec2Paths.createKeyPair);
    await user.type(await screen.findByPlaceholderText('Enter key pair name'), 'deploy');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create key pair' }));

    // Assert
    expect(await screen.findByText('The keypair already exists')).toBeInTheDocument();
    expect(downloads).toEqual([]);
  });
});
