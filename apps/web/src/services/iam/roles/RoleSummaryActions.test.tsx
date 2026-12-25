import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, lateRoute, mockApi, renderApp } from '../../../test/test-utils';
import {
  createAwsPolicy,
  createCustomerPolicy,
  createRoleDetail,
  iamApiUrls,
} from '../iam-test-data';

const ROLE_NAME = 'orders-role';
const ROLE_PATH = `/iam/roles/${ROLE_NAME}`;
const ROLE_API_PATH = iamApiUrls.role(ROLE_NAME);
const BOUNDARY = createCustomerPolicy('orders-boundary');

function mockRole(overrides: Parameters<typeof createRoleDetail>[1] = {}, extra = {}) {
  return mockApi({
    [ROLE_API_PATH]: {
      body: { role: createRoleDetail(ROLE_NAME, { description: 'Old text', ...overrides }) },
    },
    [`${ROLE_API_PATH}/policies`]: { body: { policies: [] } },
    ...extra,
  });
}

describe('Role summary and sessions', () => {
  it('should save a new description and maximum session duration', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockRole({}, { [`PATCH ${ROLE_API_PATH}`]: { status: 204 } });
    renderApp(ROLE_PATH);

    // Act
    await user.click(
      await screen.findByRole('button', { name: `Edit role summary for ${ROLE_NAME}` }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await user.clear(dialog.getByRole('textbox', { name: 'Description' }));
    await user.click(dialog.getByRole('button', { name: /Maximum session duration/ }));
    await user.click(dialog.getByRole('option', { name: '4 hours' }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    await waitFor(() => {
      expect(getRequestBodies(fetchMock, 'PATCH', ROLE_API_PATH)).toEqual([
        {
          description: '',
          maxSessionDuration: 14400,
          loaded: { description: 'Old text', maxSessionDuration: 3600 },
        },
      ]);
    });
    expect(await screen.findByText(`Role ${ROLE_NAME} updated.`)).toBeInTheDocument();
  });

  it('should refuse a custom duration outside 1 to 12 hours', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockRole();
    renderApp(ROLE_PATH);
    await user.click(
      await screen.findByRole('button', { name: `Edit role summary for ${ROLE_NAME}` }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: /Maximum session duration/ }));
    await user.click(dialog.getByRole('option', { name: 'Custom duration' }));

    // Act
    await user.type(dialog.getByRole('spinbutton', { name: 'Duration in seconds' }), '50000');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      dialog.getByText('Enter a whole number of seconds from 3600 to 43200.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', ROLE_API_PATH)).toEqual([]);
  });

  it('should revoke active sessions only after the acknowledgement', async () => {
    // Arrange
    const user = userEvent.setup();
    const revokePath = `POST ${ROLE_API_PATH}/revoke-sessions`;
    const fetchMock = mockRole({}, { [revokePath]: { status: 204 } });
    renderApp(`${ROLE_PATH}?tab=revoke-sessions`);
    await user.click(await screen.findByRole('button', { name: 'Revoke active sessions' }));
    const dialog = within(await screen.findByRole('dialog'));
    const confirm = dialog.getByRole('button', { name: 'Revoke active sessions' });
    expect(confirm).toBeDisabled();

    // Act
    await user.click(dialog.getByRole('checkbox', { name: /I acknowledge/ }));
    await user.click(confirm);

    // Assert
    expect(await screen.findByText(`Active sessions of ${ROLE_NAME} revoked.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${ROLE_API_PATH}/revoke-sessions`)).toHaveLength(1);
  });
});

describe('Role permissions boundary', () => {
  it('should show the boundary policy when one is set', async () => {
    // Arrange
    mockRole({ permissionsBoundaryArn: BOUNDARY.arn });

    // Act
    renderApp(ROLE_PATH);

    // Assert
    expect(await screen.findByText('(set)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'orders-boundary' })).toHaveAttribute(
      'href',
      `/iam/policies/${encodeURIComponent(BOUNDARY.arn)}`,
    );
  });

  it('should set the policy chosen on the Set permissions boundary page', async () => {
    // Arrange
    const user = userEvent.setup();
    const boundaryPath = `${ROLE_API_PATH}/permissions-boundary`;
    const fetchMock = mockRole(
      {},
      {
        [iamApiUrls.policies]: {
          body: { policies: [BOUNDARY, createAwsPolicy('ReadOnlyAccess')] },
        },
        [`PUT ${boundaryPath}`]: { status: 204 },
      },
    );
    renderApp(ROLE_PATH);
    await user.click(await screen.findByRole('button', { name: /Permissions boundary/ }));
    await user.click(screen.getByRole('button', { name: 'Set permissions boundary' }));

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select orders-boundary' }));
    await user.click(screen.getByRole('button', { name: 'Set boundary' }));

    // Assert
    expect(
      await screen.findByText(`Permissions boundary set for ${ROLE_NAME}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', boundaryPath)).toEqual([{ policyArn: BOUNDARY.arn }]);
  });

  it('should remove the boundary after the confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    let isRemoved = false;
    const boundaryPath = `DELETE ${ROLE_API_PATH}/permissions-boundary`;
    const fetchMock = mockRole(
      {},
      {
        [ROLE_API_PATH]: () => ({
          body: {
            role: createRoleDetail(ROLE_NAME, {
              permissionsBoundaryArn: isRemoved ? null : BOUNDARY.arn,
            }),
          },
        }),
        // The role loses its boundary while its policies are still being read again
        [`${ROLE_API_PATH}/policies`]: lateRoute({ body: { policies: [] } }),
        [boundaryPath]: () => {
          isRemoved = true;
          return { status: 204 };
        },
      },
    );
    renderApp(ROLE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Remove boundary' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove boundary' }),
    );

    // Assert
    expect(
      await screen.findByText(`Permissions boundary removed from ${ROLE_NAME}.`),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'DELETE', `${ROLE_API_PATH}/permissions-boundary`),
    ).toHaveLength(1);
  });
});
