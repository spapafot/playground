import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  type MockApiRequest,
  renderApp,
} from '../../../test/test-utils';
import { DISTRIBUTION_ID, KEY_GROUP_ID, sampleKeyGroups } from '../cloudfront-test-data';
import type { KeyGroupDetail, PublicKey } from '../cloudfront-types';
import { keyTypeOf } from './key-type';

const KEYS_API = '/api/cloudfront/public-keys';
const KEYS_PAGE = '/cloudfront/public-keys';
const GROUPS_API = '/api/cloudfront/key-groups';
const GROUPS_PAGE = '/cloudfront/key-groups';
const GROUP_API = `${GROUPS_API}/${KEY_GROUP_ID}`;
const GROUP_PAGE = `${GROUPS_PAGE}/${KEY_GROUP_ID}`;

function pem(content: string): string {
  const lines = content.match(/.{1,64}/g) ?? [];
  return ['-----BEGIN PUBLIC KEY-----', ...lines, '-----END PUBLIC KEY-----', ''].join('\n');
}

/** With the first bytes and the length of real keys, and no key in them. */
const RSA_PEM = pem('MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA'.padEnd(392, 'A'));
const ECDSA_PEM = pem('MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE'.padEnd(122, 'A').padEnd(124, '='));

const rsaKey: PublicKey = {
  id: 'KRSA',
  name: 'visitors',
  description: 'Of the shop',
  encodedKey: RSA_PEM,
  createdAt: '2027-01-05T10:00:00.000Z',
};
const ecdsaKey: PublicKey = { ...rsaKey, id: 'KEC', name: 'elliptic', encodedKey: ECDSA_PEM };
const thirdKey: PublicKey = { ...rsaKey, id: 'KNEW', name: 'newest' };

const group: KeyGroupDetail = {
  ...sampleKeyGroups[0]!,
  usedBy: [
    {
      distributionId: DISTRIBUTION_ID,
      description: 'Site of the shop',
      pathPatterns: ['/paid/*', null],
    },
  ],
};
const groupSettings = {
  name: group.name,
  description: group.description,
  publicKeyIds: group.publicKeyIds,
};

function mockKeys(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [KEYS_API]: { body: { publicKeys: [rsaKey, ecdsaKey, thirdKey] } },
    [`${KEYS_API}/KRSA`]: {
      body: { publicKey: { ...rsaKey, keyGroups: [{ id: KEY_GROUP_ID, name: 'shop' }] } },
    },
    [GROUPS_API]: { body: { keyGroups: sampleKeyGroups } },
    [GROUP_API]: { body: { keyGroup: group } },
    ...routes,
  });
}

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const field = (name: RegExp) => screen.getByRole('textbox', { name });

async function confirmDelete(): Promise<void> {
  const dialog = within(screen.getByRole('dialog'));
  await userEvent.type(dialog.getByRole('textbox'), 'delete');
  await userEvent.click(dialog.getByRole('button', { name: 'Delete' }));
}

async function toggleKey(name: RegExp): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: /^Public keys/ }));
  await userEvent.click(await screen.findByRole('option', { name }));
  await userEvent.keyboard('{Escape}');
}

describe('the type of a key', () => {
  it('should be known for the two kinds that CloudFront takes, in one line or in many', () => {
    expect(keyTypeOf(RSA_PEM)).toBe('RSA 2048');
    expect(keyTypeOf(ECDSA_PEM.replaceAll('\n', ''))).toBe('ECDSA P-256');
    expect(keyTypeOf(` ${ECDSA_PEM.replaceAll('\n', '\r\n')} `)).toBe('ECDSA P-256');
  });

  it('should be unknown for everything else', () => {
    const longer = RSA_PEM.replace('AAAA\n-----END', 'AAAAAAAA\n-----END');
    const secret = RSA_PEM.replaceAll('PUBLIC', 'PRIVATE');
    for (const text of ['', 'key', longer, secret, pem('no key!')]) {
      expect(keyTypeOf(text)).toBe('Unknown');
    }
  });
});

describe('public keys', () => {
  it('should list them with their type, and delete one', async () => {
    const fetchMock = mockKeys({ [`DELETE ${KEYS_API}/KEC`]: { status: 204 } });
    renderApp(KEYS_PAGE);

    const row = (await screen.findByRole('link', { name: 'KEC' })).closest('tr')!;
    expect(row).toHaveTextContent('ellipticECDSA P-256Of the shop');
    await userEvent.click(within(row).getByRole('radio'));
    await press('Delete');
    expect(screen.getByRole('dialog')).toHaveTextContent('elliptic');
    await confirmDelete();

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(getRequestBodies(fetchMock, 'DELETE', `${KEYS_API}/KEC`)).toHaveLength(1);
  });

  it('should create one, and say that the emulator refuses the signatures of ECDSA', async () => {
    const fetchMock = mockKeys({
      [`POST ${KEYS_API}`]: { status: 201, body: { publicKey: { id: 'KNEW' } } },
    });
    renderApp(`${KEYS_PAGE}/create`);
    await screen.findByText('Unknown');

    await press('Create public key');
    expect(screen.getByText('Enter a name for the public key.')).toBeInTheDocument();
    expect(screen.getByText(/^Enter an RSA 2048 or ECDSA P-256/)).toBeInTheDocument();
    await userEvent.type(field(/^Name/), 'my key');
    expect(screen.getByText(/^Enter up to 128 letters/)).toBeInTheDocument();
    await userEvent.clear(field(/^Name/));
    await userEvent.type(field(/^Name/), 'new');
    await userEvent.click(field(/^Key/));
    await userEvent.paste(ECDSA_PEM);
    expect(screen.getByText(/refuses every request that was signed with one/)).toBeInTheDocument();
    await userEvent.clear(field(/^Key/));
    await userEvent.click(field(/^Key/));
    await userEvent.paste(RSA_PEM);
    expect(screen.queryByText(/signed with one/)).not.toBeInTheDocument();
    await press('Create public key');

    expect(await screen.findByText('Public key new was created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', KEYS_API)).toEqual([
      { name: 'new', description: '', encodedKey: RSA_PEM },
    ]);
  });

  it('should show one with its groups, and change its description', async () => {
    const fetchMock = mockKeys({ [`PUT ${KEYS_API}/KRSA`]: { status: 204 } });
    renderApp(`${KEYS_PAGE}/KRSA`);

    expect(await screen.findByRole('heading', { name: 'visitors' })).toBeInTheDocument();
    expect(screen.getByText('RSA 2048')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: KEY_GROUP_ID })).toHaveAttribute('href', GROUP_PAGE);
    const breadcrumbs = screen.getByRole('navigation', { name: /breadcrumbs/i });
    expect(breadcrumbs).toHaveTextContent('visitors');
    await press('Edit');
    await userEvent.clear(field(/^Description/));
    await press('Save changes');

    expect(await screen.findByText('Public key visitors was updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${KEYS_API}/KRSA`)).toEqual([
      { description: '', loaded: { description: 'Of the shop' } },
    ]);
  });

  it('should keep the text of the user when the description was changed elsewhere', async () => {
    let hasChanged = false;
    const fetchMock = mockKeys({
      [`${KEYS_API}/KRSA`]: () => ({
        body: {
          publicKey: { ...rsaKey, keyGroups: [], ...(hasChanged && { description: 'Theirs' }) },
        },
      }),
      [`PUT ${KEYS_API}/KRSA`]: () => {
        if (hasChanged) return { status: 204 };
        hasChanged = true;
        return { status: 409, body: errorBody('ChangedSinceOpened', 'It was changed elsewhere.') };
      },
    });
    renderApp(`${KEYS_PAGE}/KRSA`);
    await screen.findByRole('heading', { name: 'visitors' });
    await press('Edit');
    await userEvent.type(field(/^Description/), ' and the press');

    await press('Save changes');
    expect(await screen.findByText('Description: Theirs')).toBeInTheDocument();
    await press('Save changes');

    expect(await screen.findByText('Public key visitors was updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${KEYS_API}/KRSA`)[1]).toEqual({
      description: 'Of the shop and the press',
      loaded: { description: 'Theirs' },
    });
  });

  it('should say why a key that a group has stays', async () => {
    const message = 'The key is associated with a key group.';
    mockKeys({
      [`DELETE ${KEYS_API}/KRSA`]: { status: 409, body: errorBody('PublicKeyInUse', message) },
    });
    renderApp(`${KEYS_PAGE}/KRSA`);
    await screen.findByRole('heading', { name: 'visitors' });

    await press('Delete');
    await confirmDelete();

    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('should say that there are none, or that one is missing', async () => {
    mockKeys({
      [KEYS_API]: { body: { publicKeys: [] } },
      [`${KEYS_API}/GONE`]: { status: 404, body: errorBody('NoSuchPublicKey', 'Gone.') },
    });
    const { unmount } = renderApp(KEYS_PAGE);
    expect(await screen.findByText("You don't have any public keys.")).toBeInTheDocument();
    unmount();

    renderApp(`${KEYS_PAGE}/GONE`);

    expect(await screen.findByText('The public key GONE does not exist.')).toBeInTheDocument();
  });
});

describe('key groups', () => {
  it('should open the form of the selected one', async () => {
    mockKeys();
    renderApp(GROUPS_PAGE);

    const row = (await screen.findByRole('link', { name: KEY_GROUP_ID })).closest('tr')!;
    expect(row).toHaveTextContent('Viewers who paid');
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
    await userEvent.click(within(row).getByRole('radio'));
    await press('Edit');

    expect(await screen.findByRole('heading', { name: 'Edit key group' })).toBeInTheDocument();
    expect(field(/^Name/)).toHaveValue('shop');
  });

  it('should create one with one to five keys', async () => {
    const fetchMock = mockKeys({
      [`POST ${GROUPS_API}`]: { status: 201, body: { keyGroup: { id: 'new' } } },
    });
    renderApp(`${GROUPS_PAGE}/create`);
    await screen.findByRole('heading', { name: 'Create key group' });

    await userEvent.type(field(/^Name/), 'readers');
    await press('Create key group');
    expect(screen.getByText('Choose from 1 to 5 public keys.')).toBeInTheDocument();
    await toggleKey(/^newest/);
    await press('Create key group');

    expect(await screen.findByText('Key group readers was created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', GROUPS_API)).toEqual([
      { name: 'readers', description: '', publicKeyIds: ['KNEW'] },
    ]);
  });

  it('should show one with its keys and the behaviors that trust it, and delete it', async () => {
    const fetchMock = mockKeys({ [`DELETE ${GROUP_API}`]: { status: 204 } });
    renderApp(GROUP_PAGE);

    const keyRow = (await screen.findByRole('link', { name: 'KEC' })).closest('tr')!;
    await waitFor(() => expect(keyRow).toHaveTextContent('ellipticECDSA P-256'));
    const useRow = screen.getByRole('link', { name: DISTRIBUTION_ID }).closest('tr')!;
    expect(useRow).toHaveTextContent('Site of the shop/paid/*, Default (*)');
    await press('Delete');
    await confirmDelete();

    expect(await screen.findByRole('heading', { name: /^Key groups/ })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', GROUP_API)).toHaveLength(1);
  });

  it('should keep a key that was added elsewhere, and name what the next save replaces', async () => {
    let hasChanged = false;
    const changed = { ...group, name: 'theirs', publicKeyIds: ['KRSA', 'KEC', 'KNEW'] };
    const fetchMock = mockKeys({
      [GROUP_API]: () => ({ body: { keyGroup: hasChanged ? changed : group } }),
      [`PUT ${GROUP_API}`]: ({ body }: MockApiRequest) => {
        if (hasChanged && body !== undefined) return { status: 204 };
        hasChanged = true;
        return { status: 409, body: errorBody('ChangedSinceOpened', 'It was changed elsewhere.') };
      },
    });
    renderApp(`${GROUP_PAGE}/edit`);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove elliptic' }));
    await userEvent.clear(field(/^Name/));
    await userEvent.type(field(/^Name/), 'mine');

    await press('Save changes');
    expect(await screen.findByText('Name: theirs')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove newest' })).toBeInTheDocument();
    await press('Save changes');

    expect(await screen.findByText('Key group mine was updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', GROUP_API)).toEqual([
      { ...groupSettings, name: 'mine', publicKeyIds: ['KRSA'], loaded: groupSettings },
      {
        ...groupSettings,
        name: 'mine',
        publicKeyIds: ['KRSA', 'KNEW'],
        loaded: { ...groupSettings, name: 'theirs', publicKeyIds: changed.publicKeyIds },
      },
    ]);
  });
});
