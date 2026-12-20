import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  activeTabPanel,
  createKeyDetail,
  CUSTOMER_KEY_ID,
  iamRoles,
  iamUsers,
  kmsApiUrls,
  ROOT_ONLY_POLICY,
} from '../kms-test-data';
import type { Grant, KeyDetail } from '../kms-types';

const GRANT_ID = 'b'.repeat(64);
const GRANTS_URL = kmsApiUrls.key(CUSTOMER_KEY_ID, '/grants');
const ROLE_ARN = 'arn:aws:iam::000000000000:role/admin';
const grant: Grant = {
  grantId: GRANT_ID,
  name: 'orders-app',
  granteePrincipal: ROLE_ARN,
  retiringPrincipal: null,
  operations: ['Decrypt', 'Encrypt'],
  encryptionContextEquals: {},
  encryptionContextSubset: { team: 'orders' },
  creationDate: '2026-11-21T10:00:00Z',
};

function grantRoutes(
  key: KeyDetail = createKeyDetail(CUSTOMER_KEY_ID),
  overrides: Parameters<typeof mockApi>[0] = {},
) {
  return {
    '/api/iam/users': { body: { users: iamUsers } },
    '/api/iam/roles': { body: { roles: iamRoles } },
    [kmsApiUrls.key(CUSTOMER_KEY_ID)]: { body: { key } },
    [kmsApiUrls.key(CUSTOMER_KEY_ID, '/policy')]: { body: { policy: ROOT_ONLY_POLICY } },
    [GRANTS_URL]: { body: { grants: [grant] } },
    ...overrides,
  };
}

async function openCreateGrant(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByText(GRANT_ID);
  await user.click(activeTabPanel().getByRole('button', { name: 'Create grant' }));
  return within(await screen.findByRole('dialog', { name: 'Create grant' }));
}

describe('Grants tab', () => {
  it("should list the key's grants with their constraints", async () => {
    // Arrange
    mockApi(grantRoutes());

    // Act
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=grants`);

    // Assert
    expect(await screen.findByText(GRANT_ID)).toBeInTheDocument();
    expect(screen.getByText('orders-app')).toBeInTheDocument();
    expect(screen.getByText('Decrypt, Encrypt')).toBeInTheDocument();
    expect(screen.getByText('Encryption context subset: team=orders')).toBeInTheDocument();
  });

  it('should refuse a grant without a grantee or operations', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(grantRoutes());
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=grants`);
    const dialog = await openCreateGrant(user);

    // Act
    await user.click(dialog.getByRole('button', { name: 'Create grant' }));

    // Assert
    expect(dialog.getByText('Enter the grantee principal.')).toBeInTheDocument();
    expect(dialog.getByText('Choose at least one operation.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', GRANTS_URL)).toEqual([]);
  });

  it('should create a grant with the chosen operations and encryption context', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      grantRoutes(undefined, {
        [`POST ${GRANTS_URL}`]: { status: 201, body: { grant: { grantId: GRANT_ID } } },
      }),
    );
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=grants`);
    const dialog = await openCreateGrant(user);

    // Act
    await user.type(dialog.getByRole('combobox', { name: 'Grantee principal' }), ROLE_ARN);
    await user.click(dialog.getByRole('button', { name: /Operations/ }));
    await user.click(await dialog.findByRole('option', { name: 'Decrypt' }));
    await user.click(dialog.getByRole('radio', { name: /Encryption context equals/ }));
    await user.type(dialog.getByRole('textbox', { name: 'Encryption context key 1' }), 'team');
    await user.type(dialog.getByRole('textbox', { name: 'Encryption context value 1' }), 'orders');
    await user.click(dialog.getByRole('button', { name: 'Create grant' }));

    // Assert
    expect(await screen.findByText(`Created the grant ${GRANT_ID}.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', GRANTS_URL)).toEqual([
      {
        granteePrincipal: ROLE_ARN,
        operations: ['Decrypt'],
        encryptionContextEquals: { team: 'orders' },
      },
    ]);
  });

  it('should offer only the operations of a signing key, without encryption context', async () => {
    // Arrange
    const user = userEvent.setup();
    const signingKey = createKeyDetail(CUSTOMER_KEY_ID, {
      keySpec: 'RSA_2048',
      keyUsage: 'SIGN_VERIFY',
    });
    mockApi(grantRoutes(signingKey));
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=grants`);
    const dialog = await openCreateGrant(user);

    // Act
    await user.click(dialog.getByRole('button', { name: /Operations/ }));

    // Assert
    const options = await dialog.findAllByRole('option');
    expect(
      options.map((option) => option.getAttribute('aria-label') ?? option.textContent),
    ).toEqual(expect.arrayContaining(['Sign', 'Verify', 'GetPublicKey']));
    expect(options).toHaveLength(6);
    expect(dialog.queryByRole('option', { name: 'Decrypt' })).not.toBeInTheDocument();
    expect(dialog.queryByText(/Encryption context constraints/)).not.toBeInTheDocument();
  });

  it.each([
    ['Retire', `/grants/${GRANT_ID}/retire`, 'POST', 'Retired'],
    ['Revoke', `/grants/${GRANT_ID}`, 'DELETE', 'Revoked'],
  ])('should %s the selected grant', async (button, suffix, method, done) => {
    // Arrange
    const user = userEvent.setup();
    const url = kmsApiUrls.key(CUSTOMER_KEY_ID, suffix);
    const fetchMock = mockApi(grantRoutes(undefined, { [`${method} ${url}`]: { status: 204 } }));
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=grants`);
    await user.click(await screen.findByRole('radio', { name: `Select ${GRANT_ID}` }));
    await user.click(activeTabPanel().getByRole('button', { name: button }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('button', { name: button }));

    // Assert
    expect(await screen.findByText(`${done} the grant ${GRANT_ID}.`)).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.filter(
        ([input, init]) => String(input) === url && (init as RequestInit).method === method,
      ),
    ).toHaveLength(1);
  });

  it('should report a refused retirement', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = kmsApiUrls.key(CUSTOMER_KEY_ID, `/grants/${GRANT_ID}/retire`);
    mockApi(
      grantRoutes(undefined, {
        [`POST ${url}`]: {
          status: 400,
          body: errorBody('AccessDeniedException', 'Only the retiring principal can retire.'),
        },
      }),
    );
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}?tab=grants`);
    await user.click(await screen.findByRole('radio', { name: `Select ${GRANT_ID}` }));
    await user.click(activeTabPanel().getByRole('button', { name: 'Retire' }));

    // Act
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Retire' }),
    );

    // Assert
    expect(await screen.findByText('Only the retiring principal can retire.')).toBeInTheDocument();
  });
});
