import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { KeySummary } from '../../kms/kms-types';
import { ZONE_PATH, ZONE_URL, zoneDetail, zoneRoutes } from '../route53-test-data';
import type { Dnssec, KeySigningKey } from '../route53-types';

const DNSSEC_URL = `${ZONE_URL}/dnssec`;
const KEYS_URL = '/api/kms/keys?manager=customer';

function keySigningKey(overrides: Partial<KeySigningKey> = {}): KeySigningKey {
  return {
    name: 'ksk_1',
    status: 'ACTIVE',
    statusMessage: null,
    kmsKeyArn: 'arn:aws:kms:us-east-1:000000000000:key/key-1',
    createdAt: '2026-01-01T10:00:00.000Z',
    lastModifiedAt: '2026-01-01T10:00:00.000Z',
    keyTag: 8379,
    flag: 257,
    signingAlgorithm: 'ECDSAP256SHA256',
    signingAlgorithmType: 13,
    digestAlgorithm: 'SHA-256',
    digestAlgorithmType: 2,
    digest: 'ABCDEF',
    publicKey: 'publicKey==',
    dnskeyRecord: '257 3 13 publicKey==',
    dsRecord: '8379 13 2 ABCDEF',
    ...overrides,
  };
}

function kmsKey(overrides: Partial<KeySummary>): Partial<KeySummary> {
  return {
    keyId: 'key-1',
    arn: 'arn:aws:kms:us-east-1:000000000000:key/key-1',
    aliases: ['first'],
    keyState: 'Enabled',
    keySpec: 'ECC_NIST_P256',
    keyUsage: 'SIGN_VERIFY',
    ...overrides,
  };
}

function routes(dnssec: Partial<Dnssec>) {
  return {
    ...zoneRoutes({ zone: zoneDetail(), records: [] }),
    [DNSSEC_URL]: {
      body: {
        dnssec: { status: 'NOT_SIGNING', statusMessage: null, keySigningKeys: [], ...dnssec },
      },
    },
    [KEYS_URL]: { body: { keys: [] } },
  };
}

const openTab = () => renderApp(`${ZONE_PATH}?tab=dnssec`);

describe('DnssecTab', () => {
  it('should enable signing with a new key', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...routes({}), [`${DNSSEC_URL}/enable`]: { status: 204 } });
    openTab();

    // Act
    await user.click(await screen.findByRole('button', { name: 'Enable DNSSEC signing' }));
    const dialog = screen.getByRole('dialog', { name: 'Enable DNSSEC signing' });
    await user.type(within(dialog).getByRole('textbox', { name: /KSK name/ }), 'ksk_1');
    await user.type(within(dialog).getByRole('textbox', { name: /Alias/ }), 'dnssec');
    await user.click(within(dialog).getByRole('button', { name: 'Create KSK and enable signing' }));

    // Assert
    expect(await screen.findByText('DNSSEC signing is on for shop.test.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${DNSSEC_URL}/enable`)).toEqual([
      { newKey: { name: 'ksk_1', kmsKey: { newAlias: 'dnssec' } } },
    ]);
  });

  it('should not send a name that Route 53 refuses', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes({}));
    openTab();

    // Act
    await user.click(await screen.findByRole('button', { name: 'Enable DNSSEC signing' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: /KSK name/ }), 'bad-name');
    await user.click(within(dialog).getByRole('button', { name: 'Create KSK and enable signing' }));

    // Assert
    expect(
      within(dialog).getByText('Enter 3 to 128 letters, numbers and underscores.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${DNSSEC_URL}/enable`)).toEqual([]);
  });

  it('should sign with the active key that the zone has', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...routes({ keySigningKeys: [keySigningKey()] }),
      [`${DNSSEC_URL}/enable`]: { status: 204 },
    });
    openTab();

    // Act
    await user.click(await screen.findByRole('button', { name: 'Enable DNSSEC signing' }));
    await user.click(screen.getByRole('button', { name: 'Enable signing' }));

    // Assert
    expect(await screen.findByText('DNSSEC signing is on for shop.test.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${DNSSEC_URL}/enable`)).toEqual([{ newKey: null }]);
  });

  it('should show the DS record and keep the only active key while signing', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(routes({ status: 'SIGNING', keySigningKeys: [keySigningKey()] }));
    openTab();

    // Act and assert
    await user.click(
      await screen.findByRole('button', { name: 'View information to create DS record' }),
    );
    expect(screen.getByText('8379 13 2 ABCDEF')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('radio', { name: 'Select ksk_1' }));
    await user.click(screen.getByRole('button', { name: 'Switch to advanced view' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    expect(screen.getByRole('menuitem', { name: /Deactivate KSK/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: /Delete KSK/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should delete an inactive key', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...routes({ keySigningKeys: [keySigningKey({ status: 'INACTIVE' })] }),
      [`${ZONE_URL}/key-signing-keys/ksk_1`]: { status: 204 },
    });
    openTab();

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select ksk_1' }));
    await user.click(screen.getByRole('button', { name: 'Switch to advanced view' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete KSK' }));
    await user.type(screen.getByRole('textbox', { name: /To confirm deletion/ }), 'delete');
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Key-signing key ksk_1 was deleted.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toHaveLength(1);
  });

  it('should create a key and close the dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const created = keySigningKey({ name: 'ksk_2' });
    const dnssec: Dnssec = {
      status: 'NOT_SIGNING',
      statusMessage: null,
      keySigningKeys: [keySigningKey()],
    };
    const fetchMock = mockApi({
      ...routes({}),
      [DNSSEC_URL]: () => ({ body: { dnssec } }),
      [`${ZONE_URL}/key-signing-keys`]: () => {
        dnssec.keySigningKeys = [...dnssec.keySigningKeys, created];
        return { status: 201, body: { keySigningKey: created } };
      },
    });
    openTab();

    // Act
    await user.click(await screen.findByRole('button', { name: 'Switch to advanced view' }));
    await user.click(screen.getByRole('button', { name: 'Create KSK' }));
    const dialog = screen.getByRole('dialog', { name: 'Create KSK' });
    await user.type(within(dialog).getByRole('textbox', { name: /KSK name/ }), 'ksk_2');
    await user.type(within(dialog).getByRole('textbox', { name: /Alias/ }), 'dnssec');
    await user.click(within(dialog).getByRole('button', { name: 'Create KSK' }));

    // Assert
    expect(await screen.findByText('KSK ksk_2 was created.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByRole('row', { name: /ksk_2/ })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${ZONE_URL}/key-signing-keys`)).toEqual([
      { name: 'ksk_2', kmsKey: { newAlias: 'dnssec' }, isActive: true },
    ]);
  });

  it('should offer only free keys that sign, and show the reason of a refusal', async () => {
    // Arrange
    const user = userEvent.setup();
    const secondArn = 'arn:aws:kms:us-east-1:000000000000:key/key-2';
    const fetchMock = mockApi({
      ...routes({ keySigningKeys: [keySigningKey()] }),
      [KEYS_URL]: {
        body: {
          keys: [
            kmsKey({}),
            kmsKey({ keyId: 'key-2', arn: secondArn, aliases: ['second'] }),
            kmsKey({ keyId: 'key-3', arn: 'arn:3', aliases: ['data'], keySpec: 'RSA_2048' }),
          ],
        },
      },
      [`${ZONE_URL}/key-signing-keys`]: {
        status: 400,
        body: errorBody('InvalidKMSArn', 'The key does not work.'),
      },
    });
    openTab();

    // Act
    await user.click(await screen.findByRole('button', { name: 'Switch to advanced view' }));
    await user.click(screen.getByRole('button', { name: 'Create KSK' }));
    const dialog = screen.getByRole('dialog', { name: 'Create KSK' });
    await user.type(within(dialog).getByRole('textbox', { name: /KSK name/ }), 'ksk_2');
    await user.click(within(dialog).getByRole('radio', { name: /Choose customer managed key/ }));
    await user.click(within(dialog).getByRole('button', { name: /Choose a key/ }));
    expect(await within(dialog).findAllByRole('option')).toHaveLength(1);
    await user.click(within(dialog).getByRole('option', { name: /second/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Create KSK' }));

    // Assert
    expect(await within(dialog).findByText(/The key does not work/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${ZONE_URL}/key-signing-keys`)).toEqual([
      { name: 'ksk_2', kmsKey: { arn: secondArn }, isActive: true },
    ]);
  });
});
