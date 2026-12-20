import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import {
  activeTabPanel,
  createKeyDetail,
  CUSTOMER_KEY_ID,
  kmsApiUrls,
  ROOT_ONLY_POLICY,
} from '../kms-test-data';

const PEM =
  '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE\n-----END PUBLIC KEY-----\n';
const signingKey = createKeyDetail(CUSTOMER_KEY_ID, {
  keySpec: 'ECC_NIST_P256',
  keyUsage: 'SIGN_VERIFY',
  encryptionAlgorithms: [],
  signingAlgorithms: ['ECDSA_SHA_256'],
});
const downloads: Array<{ fileName: string; blob: Blob }> = [];

function keyRoutes(key = signingKey, overrides: Parameters<typeof mockApi>[0] = {}) {
  return {
    [kmsApiUrls.key(CUSTOMER_KEY_ID)]: { body: { key } },
    [kmsApiUrls.key(CUSTOMER_KEY_ID, '/policy')]: { body: { policy: ROOT_ONLY_POLICY } },
    [kmsApiUrls.key(CUSTOMER_KEY_ID, '/public-key')]: {
      body: { publicKey: { pem: PEM, keySpec: key.keySpec, keyUsage: key.keyUsage } },
    },
    ...overrides,
  };
}

beforeEach(() => {
  downloads.length = 0;
  const blobs = new Map<string, Blob>();
  URL.createObjectURL = (blob: Blob | MediaSource) => {
    const url = `blob:public-key-${blobs.size}`;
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

describe('Public key tab', () => {
  describe('when the key is asymmetric', () => {
    it('should show a Public key tab and no Key rotation tab', async () => {
      // Arrange
      mockApi(keyRoutes());

      // Act
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);

      // Assert
      await screen.findByRole('button', { name: 'Key actions' });
      expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
        'Key policy',
        'Cryptographic configuration',
        'Public key',
        'Tags',
        'Aliases',
        'Grants',
      ]);
    });

    it('should show the public key as PEM and download it as a .pem file', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(keyRoutes());
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=publicKey`);
      await screen.findByText(/BEGIN PUBLIC KEY/);

      // Act
      await user.click(activeTabPanel().getByRole('button', { name: 'Download' }));

      // Assert
      expect(downloads.map((download) => download.fileName)).toEqual([`${CUSTOMER_KEY_ID}.pem`]);
      expect(await downloads[0]?.blob.text()).toBe(PEM);
    });

    it('should list the signing algorithms in the cryptographic configuration', async () => {
      // Arrange
      mockApi(keyRoutes());

      // Act
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=cryptographicConfiguration`);

      // Assert
      expect(await screen.findByText('Signing Algorithms')).toBeInTheDocument();
      expect(screen.getByText('ECDSA_SHA_256')).toBeInTheDocument();
      expect(screen.getByText('Sign and verify')).toBeInTheDocument();
      expect(screen.queryByText('Encryption Algorithms')).not.toBeInTheDocument();
    });

    it('should say so when the emulator cannot return the public key', async () => {
      // Arrange
      mockApi(
        keyRoutes(signingKey, {
          [kmsApiUrls.key(CUSTOMER_KEY_ID, '/public-key')]: {
            status: 501,
            body: errorBody('UNSUPPORTED', 'GetPublicKey is not implemented for this key spec.'),
          },
        }),
      );

      // Act
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=publicKey`);

      // Assert
      expect(await screen.findByText('Not supported by the emulator')).toBeInTheDocument();
      expect(activeTabPanel().getByRole('button', { name: 'Download' })).toBeDisabled();
    });
  });

  describe('when the key is pending deletion', () => {
    it('should explain why there is no public key, without asking for it or offering Retry', async () => {
      // Arrange
      const pendingKey = { ...signingKey, keyState: 'PendingDeletion' };
      const fetchMock = mockApi(keyRoutes(pendingKey));

      // Act
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=publicKey`);

      // Assert
      expect(await screen.findByText('Public key not available')).toBeVisible();
      expect(activeTabPanel().queryByRole('button', { name: 'Retry' })).toBeNull();
      expect(activeTabPanel().getByRole('button', { name: 'Download' })).toBeDisabled();
      const requested = fetchMock.mock.calls.map(([url]) => String(url));
      expect(requested.some((url) => url.endsWith('/public-key'))).toBe(false);
    });
  });

  describe('when the key is an HMAC key', () => {
    it('should show neither a Public key tab nor a Key rotation tab', async () => {
      // Arrange
      const hmacKey = createKeyDetail(CUSTOMER_KEY_ID, {
        keySpec: 'HMAC_256',
        keyUsage: 'GENERATE_VERIFY_MAC',
        encryptionAlgorithms: [],
        macAlgorithms: ['HMAC_SHA_256'],
      });
      mockApi(keyRoutes(hmacKey));

      // Act
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=publicKey`);

      // Assert
      await screen.findByRole('button', { name: 'Key actions' });
      expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
        'Key policy',
        'Cryptographic configuration',
        'Tags',
        'Aliases',
        'Grants',
      ]);
      expect(screen.getByRole('tab', { name: 'Key policy' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
    });
  });
});
