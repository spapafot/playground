import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { buildKeyPolicy } from '../key-policy';
import {
  activeTabPanel,
  createKeyDetail,
  CUSTOMER_KEY_ID,
  iamRoles,
  iamUsers,
  kmsApiUrls,
} from '../kms-test-data';

const ADMIN_ARN = 'arn:aws:iam::000000000000:role/admin';
const USER_ARN = 'arn:aws:iam::000000000000:user/app';
const POLICY_URL = kmsApiUrls.key(CUSTOMER_KEY_ID, '/policy');
const consolePolicy = buildKeyPolicy({
  administratorArns: [ADMIN_ARN],
  userArns: [],
  allowAdministratorsToDelete: true,
});

interface PolicyStatement {
  Sid: string;
  Principal: { AWS: string | string[] };
  Action: string[];
}

function sentStatements(fetchMock: ReturnType<typeof mockApi>): PolicyStatement[] {
  const [body] = getRequestBodies(fetchMock, 'PUT', POLICY_URL) as Array<{ policy: string }>;
  return (JSON.parse(body?.policy ?? '{}') as { Statement: PolicyStatement[] }).Statement;
}

function keyRoutes(policy = consolePolicy) {
  return {
    '/api/iam/users': { body: { users: iamUsers } },
    '/api/iam/roles': { body: { roles: iamRoles } },
    [kmsApiUrls.key(CUSTOMER_KEY_ID)]: { body: { key: createKeyDetail(CUSTOMER_KEY_ID) } },
    [POLICY_URL]: { body: { policy } },
    [`PUT ${POLICY_URL}`]: { status: 204 },
  };
}

describe('Key policy default view', () => {
  it('should show the key administrators and key users the policy names', async () => {
    // Arrange
    mockApi(keyRoutes());

    // Act
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);

    // Assert
    const administrators = within(await screen.findByRole('table', { name: 'Key administrators' }));
    expect(administrators.getByText('admin')).toBeInTheDocument();
    expect(administrators.getByText('Role')).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: 'Allow key administrators to delete this key.' }),
    ).toBeChecked();
    expect(screen.getByText('No key users')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch to policy view' })).toBeInTheDocument();
  });

  it('should add key users to the policy, keeping its other statements', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(keyRoutes());
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);
    await user.click(await screen.findByRole('button', { name: 'Add key users' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add key users' }));

    // Act
    await user.click(await dialog.findByRole('checkbox', { name: 'app is not selected' }));
    await user.click(dialog.getByRole('button', { name: 'Add' }));

    // Assert
    expect(
      await screen.findByText(`Updated the key policy of ${CUSTOMER_KEY_ID}.`),
    ).toBeInTheDocument();
    const statements = sentStatements(fetchMock);
    expect(statements.map((statement) => statement.Sid)).toEqual([
      'Enable IAM User Permissions',
      'Allow administration of the key',
      'Allow use of the key',
      'Allow attachment of persistent resources',
    ]);
    expect(statements[2]?.Principal).toEqual({ AWS: USER_ARN });
  });

  it('should remove a key administrator and their statement', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(keyRoutes());
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);
    const administrators = within(await screen.findByRole('table', { name: 'Key administrators' }));

    // Act
    await user.click(administrators.getByRole('checkbox', { name: 'Select admin' }));
    await user.click(screen.getByRole('button', { name: 'Remove key administrators' }));

    // Assert
    await screen.findByText(`Updated the key policy of ${CUSTOMER_KEY_ID}.`);
    expect(sentStatements(fetchMock).map((statement) => statement.Sid)).toEqual([
      'Enable IAM User Permissions',
    ]);
  });

  it('should take the deletion actions away when key deletion is turned off', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(keyRoutes());
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);

    // Act
    await user.click(
      await screen.findByRole('checkbox', { name: 'Allow key administrators to delete this key.' }),
    );

    // Assert
    await screen.findByText(`Updated the key policy of ${CUSTOMER_KEY_ID}.`);
    expect(sentStatements(fetchMock)[1]?.Action).not.toContain('kms:ScheduleKeyDeletion');
  });

  it('should keep the focus on the deletion checkbox while it saves once', async () => {
    // Arrange
    const user = userEvent.setup();
    let answer = () => {};
    const fetchMock = mockApi({
      ...keyRoutes(),
      [POLICY_URL]: { body: { policy: consolePolicy } },
      [`PUT ${POLICY_URL}`]: () =>
        new Promise((resolve) => {
          answer = () => resolve({ status: 204 });
        }),
    });
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);
    const deletion = await screen.findByRole('checkbox', {
      name: 'Allow key administrators to delete this key.',
    });

    // Act
    await user.click(deletion);
    await waitFor(() => expect(deletion).toHaveAttribute('aria-disabled', 'true'));
    await user.click(deletion);

    // Assert
    expect(deletion).toBeEnabled();
    expect(deletion).toHaveFocus();
    answer();
    await screen.findByText(`Updated the key policy of ${CUSTOMER_KEY_ID}.`);
    expect(getRequestBodies(fetchMock, 'PUT', POLICY_URL)).toHaveLength(1);
  });

  describe('when the policy changed since the page read it', () => {
    const otherAdminPolicy = buildKeyPolicy({
      administratorArns: [ADMIN_ARN, 'arn:aws:iam::000000000000:role/elsewhere'],
      userArns: [],
      allowAdministratorsToDelete: true,
    });
    const customPolicy = '{"Version":"2012-10-17","Statement":[]}';

    /** Answers a PUT as the API does, from a policy that a test changes behind the page. */
    function changingPolicy() {
      const state = { policy: consolePolicy };
      const fetchMock = mockApi({
        ...keyRoutes(),
        [POLICY_URL]: () => ({ body: { policy: state.policy } }),
        [`PUT ${POLICY_URL}`]: ({ body }) => {
          const input = body as { policy: string; loaded: string };
          if (input.loaded !== state.policy) {
            return { status: 409, body: errorBody('ChangedSinceOpened', 'It changed.') };
          }
          state.policy = input.policy;
          return { status: 204 };
        },
      });
      return { state, fetchMock };
    }

    it('should keep the chosen users and add them to the new policy the second time', async () => {
      // Arrange
      const user = userEvent.setup();
      const { state, fetchMock } = changingPolicy();
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);
      await user.click(await screen.findByRole('button', { name: 'Add key users' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Add key users' }));
      await user.click(await dialog.findByRole('checkbox', { name: 'app is not selected' }));
      state.policy = otherAdminPolicy;

      // Act
      await user.click(dialog.getByRole('button', { name: 'Add' }));

      // Assert
      expect(
        await dialog.findByText('The key policy changed since you opened this page'),
      ).toBeInTheDocument();
      await user.click(dialog.getByRole('button', { name: 'Add' }));
      await screen.findByText(`Updated the key policy of ${CUSTOMER_KEY_ID}.`);
      const [, second] = getRequestBodies(fetchMock, 'PUT', POLICY_URL) as { loaded: string }[];
      expect(second?.loaded).toBe(otherAdminPolicy);
      expect(state.policy).toContain('role/elsewhere');
      expect(state.policy).toContain(USER_ARN);
    });

    it('should show the current policy after a refused one-click change', async () => {
      // Arrange
      const user = userEvent.setup();
      const { state } = changingPolicy();
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);
      const deletion = await screen.findByRole('checkbox', {
        name: 'Allow key administrators to delete this key.',
      });
      state.policy = otherAdminPolicy;

      // Act
      await user.click(deletion);

      // Assert
      expect(
        await screen.findByText(
          'Nothing was saved. This page now shows the current policy. Check it and try again.',
        ),
      ).toBeInTheDocument();
      expect(await screen.findByText('elsewhere')).toBeInTheDocument();
      await user.click(
        screen.getByRole('checkbox', { name: 'Allow key administrators to delete this key.' }),
      );
      await screen.findByText(`Updated the key policy of ${CUSTOMER_KEY_ID}.`);
      expect(state.policy).toContain('role/elsewhere');
      expect(state.policy).not.toContain('kms:ScheduleKeyDeletion');
    });

    it('should say why nothing was saved when the new policy has no default view', async () => {
      // Arrange
      const user = userEvent.setup();
      const { state } = changingPolicy();
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);
      const deletion = await screen.findByRole('checkbox', {
        name: 'Allow key administrators to delete this key.',
      });
      state.policy = customPolicy;

      // Act
      await user.click(deletion);

      // Assert
      expect(
        await screen.findByText('The key policy changed since you opened this page'),
      ).toBeInTheDocument();
      expect(screen.getByText(/^Nothing was saved\./)).toBeInTheDocument();
      expect(state.policy).toBe(customPolicy);
      expect(await activeTabPanel().findByRole('button', { name: 'Edit' })).toBeEnabled();
    });
  });

  it('should switch to the policy view and back', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(keyRoutes());
    renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Switch to policy view' }));

    // Assert
    expect(activeTabPanel().getByText(/"Sid": "Allow administration of the key"/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Switch to default view' }));
    expect(screen.getByRole('table', { name: 'Key administrators' })).toBeInTheDocument();
  });

  describe('when the policy was edited away from the default', () => {
    it('should show the policy view only', async () => {
      // Arrange
      const edited = JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Sid: 'Custom',
            Effect: 'Allow',
            Principal: { AWS: ADMIN_ARN },
            Action: 'kms:*',
            Resource: '*',
          },
        ],
      });
      mockApi(keyRoutes(edited));

      // Act
      renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);

      // Assert
      expect(await screen.findByText(/"Sid": "Custom"/)).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Switch to default view' }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole('table', { name: 'Key administrators' })).not.toBeInTheDocument();
    });
  });
});
