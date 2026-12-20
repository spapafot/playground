import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createAwsPolicy,
  createCustomerPolicy,
  createPolicyDetail,
  createPolicyVersion,
  createRoleSummary,
  createUserSummary,
  iamApiUrls,
} from '../iam-test-data';
import { CATALOG_ROUTE } from '../policy-visual/policy-actions-test-data';

const ordersPolicy = createCustomerPolicy('orders-policy', { defaultVersionId: 'v2' });
const POLICY_API_PATH = iamApiUrls.policy(ordersPolicy.arn);
const POLICY_PATH = `/iam/policies/${encodeURIComponent(ordersPolicy.arn)}`;

function mockPolicyApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [POLICY_API_PATH]: { body: { policy: createPolicyDetail(ordersPolicy) } },
    [`${POLICY_API_PATH}/versions`]: {
      body: { versions: [createPolicyVersion('v2', true), createPolicyVersion('v1')] },
    },
    [`${POLICY_API_PATH}/entities`]: {
      body: { entities: [{ name: 'lambda-role', id: 'AROA1', type: 'Role' }] },
    },
    ...extraRoutes,
  });
}

describe('PolicyDetailPage', () => {
  describe('when the policy is customer managed', () => {
    it('should show the details and the summary of the default version', async () => {
      // Arrange
      mockPolicyApi(CATALOG_ROUTE);

      // Act
      renderApp(POLICY_PATH);

      // Assert
      expect(await screen.findByText('Customer managed')).toBeInTheDocument();
      expect(screen.getByText(ordersPolicy.arn)).toBeInTheDocument();
      const summary = await screen.findByRole('table', { name: 'Allow (1 of 2 services)' });
      const logsRow = within(summary).getByText('CloudWatch Logs').closest('tr');
      expect(within(logsRow as HTMLElement).getByText('Full access')).toBeVisible();
      expect(within(logsRow as HTMLElement).getByText('All resources')).toBeVisible();
      expect(screen.getAllByRole('button', { name: 'Edit policy permissions' })).toHaveLength(2);
      expect(await screen.findByRole('tab', { name: 'Policy versions (2)' })).toBeInTheDocument();
    });

    it('should show the JSON of the default version on JSON', async () => {
      // Arrange
      const user = userEvent.setup();
      mockPolicyApi(CATALOG_ROUTE);
      renderApp(POLICY_PATH);
      await screen.findByRole('table', { name: 'Allow (1 of 2 services)' });

      // Act
      await user.click(screen.getByRole('button', { name: 'JSON' }));

      // Assert
      expect(screen.getByLabelText('Policy JSON (Version 2)')).toHaveTextContent('"logs:*"');
    });

    it('should detach the policy from the selected entity', async () => {
      // Arrange
      const user = userEvent.setup();
      const detachPath = `${iamApiUrls.role('lambda-role')}/policies/${encodeURIComponent(ordersPolicy.arn)}`;
      const fetchMock = mockPolicyApi({ [`DELETE ${detachPath}`]: { status: 204 } });
      renderApp(`${POLICY_PATH}?tab=entities`);
      expect(await screen.findByRole('link', { name: 'lambda-role' })).toHaveAttribute(
        'href',
        '/iam/roles/lambda-role',
      );
      const entityRow = screen.getByRole('link', { name: 'lambda-role' }).closest('tr');
      expect(within(entityRow as HTMLElement).getByText('Roles')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('checkbox', { name: 'Select lambda-role' }));
      await user.click(screen.getByRole('button', { name: 'Detach' }));
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Detach' }),
      );

      // Assert
      expect(await screen.findByText('Detached orders-policy from lambda-role.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', detachPath)).toHaveLength(1);
    });

    it('should attach the policy to the entities picked in Attach', async () => {
      // Arrange
      const user = userEvent.setup();
      const attachPath = `${iamApiUrls.user('developer')}/policies`;
      const fetchMock = mockPolicyApi({
        [iamApiUrls.roles]: { body: { roles: [createRoleSummary('lambda-role')] } },
        [iamApiUrls.users]: { body: { users: [createUserSummary('developer')] } },
        [iamApiUrls.groups]: { body: { groups: [] } },
        [`POST ${attachPath}`]: { status: 204 },
      });
      renderApp(`${POLICY_PATH}?tab=entities`);
      await user.click(await screen.findByRole('button', { name: 'Attach' }));
      const dialog = await screen.findByRole('dialog', { name: 'Attach orders-policy' });
      expect(within(dialog).queryByText('lambda-role')).not.toBeInTheDocument();

      // Act
      await user.click(await within(dialog).findByRole('checkbox', { name: 'Select developer' }));
      await user.click(within(dialog).getByRole('button', { name: 'Attach policy' }));

      // Assert
      expect(await screen.findByText('Attached orders-policy to developer.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', attachPath)).toEqual([
        { policyArns: [ordersPolicy.arn] },
      ]);
    });

    it('should list the roles and users the policy bounds and remove a boundary', async () => {
      // Arrange
      const user = userEvent.setup();
      const boundaryPath = `${iamApiUrls.user('developer')}/permissions-boundary`;
      const fetchMock = mockPolicyApi({
        [`${POLICY_API_PATH}/entities?usage=PermissionsBoundary`]: {
          body: { entities: [{ name: 'developer', id: 'AIDA1', type: 'User' }] },
        },
        [`DELETE ${boundaryPath}`]: { status: 204 },
      });
      renderApp(`${POLICY_PATH}?tab=entities`);
      const table = await screen.findByRole('table', {
        name: 'Attached as a permissions boundary',
      });

      // Act
      await user.click(
        await within(table).findByRole('checkbox', { name: 'Select developer boundary' }),
      );
      await user.click(screen.getByRole('button', { name: 'Remove boundary' }));
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove boundary' }),
      );

      // Assert
      expect(
        await screen.findByText('Removed the permissions boundary of developer.'),
      ).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', boundaryPath)).toHaveLength(1);
    });

    it('should change the boundary of the selected entity to another policy', async () => {
      // Arrange
      const user = userEvent.setup();
      const otherPolicy = createCustomerPolicy('other-boundary');
      const boundaryPath = `${iamApiUrls.role('lambda-role')}/permissions-boundary`;
      const fetchMock = mockPolicyApi({
        [`${POLICY_API_PATH}/entities?usage=PermissionsBoundary`]: {
          body: { entities: [{ name: 'lambda-role', id: 'AROA1', type: 'Role' }] },
        },
        [iamApiUrls.policies]: { body: { policies: [ordersPolicy, otherPolicy] } },
        [`PUT ${boundaryPath}`]: { status: 204 },
      });
      renderApp(`${POLICY_PATH}?tab=entities`);
      const table = await screen.findByRole('table', {
        name: 'Attached as a permissions boundary',
      });
      await user.click(
        await within(table).findByRole('checkbox', { name: 'Select lambda-role boundary' }),
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Change' }));
      const dialog = await screen.findByRole('dialog', { name: 'Change permissions boundary' });
      await user.click(await within(dialog).findByRole('radio', { name: 'Select other-boundary' }));
      expect(
        within(dialog).queryByRole('radio', { name: 'Select orders-policy' }),
      ).not.toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Change boundary' }));

      // Assert
      expect(
        await screen.findByText(
          'Changed the permissions boundary of lambda-role to other-boundary.',
        ),
      ).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', boundaryPath)).toEqual([
        { policyArn: otherPolicy.arn },
      ]);
    });

    it('should make the selected version the default', async () => {
      // Arrange
      const user = userEvent.setup();
      const defaultVersionPath = `${POLICY_API_PATH}/default-version`;
      const fetchMock = mockPolicyApi({ [`PUT ${defaultVersionPath}`]: { status: 204 } });
      renderApp(`${POLICY_PATH}?tab=versions`);
      expect(await screen.findByRole('checkbox', { name: 'Select Version 2' })).toBeDisabled();

      // Act
      await user.click(screen.getByRole('checkbox', { name: 'Select Version 1' }));
      await user.click(screen.getByRole('button', { name: 'Set as default' }));

      // Assert
      expect(await screen.findByText('Version 1 is now the default version.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', defaultVersionPath)).toEqual([{ versionId: 'v1' }]);
    });
  });

  describe('when the policy is AWS managed', () => {
    it('should offer neither Edit, Delete nor Tags', async () => {
      // Arrange
      const awsPolicy = createAwsPolicy('AdministratorAccess');
      mockApi({
        [iamApiUrls.policy(awsPolicy.arn)]: { body: { policy: createPolicyDetail(awsPolicy) } },
        [`${iamApiUrls.policy(awsPolicy.arn)}/versions`]: {
          body: { versions: [createPolicyVersion('v1', true)] },
        },
      });

      // Act
      renderApp(`/iam/policies/${encodeURIComponent(awsPolicy.arn)}`);

      // Assert
      expect(await screen.findByText('AWS managed')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Edit policy permissions' }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: 'Tags' })).not.toBeInTheDocument();
    });
  });

  describe('when the policy does not exist', () => {
    it('should say so with a link back to the policies', async () => {
      // Arrange
      mockApi({
        [POLICY_API_PATH]: {
          status: 404,
          body: errorBody('NoSuchEntityException', 'Policy was not found.'),
        },
      });

      // Act
      renderApp(POLICY_PATH);

      // Assert
      expect(await screen.findByText('Policy not found')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Go to Policies' })).toHaveAttribute(
        'href',
        '/iam/policies',
      );
    });
  });

  describe('when the URL holds no policy ARN', () => {
    it('should show the not-found state without asking for the policy', async () => {
      // Arrange
      const fetchMock = mockApi({});

      // Act
      renderApp('/iam/policies/not-an-arn');

      // Assert
      expect(await screen.findByText('Policy not found')).toBeInTheDocument();
      const requestedPaths = fetchMock.mock.calls.map(([input]) => String(input));
      expect(requestedPaths.some((path) => path.includes('not-an-arn'))).toBe(false);
    });
  });
});
