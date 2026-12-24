import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createAttachedPolicy,
  createAwsPolicy,
  createInlinePolicy,
  createRoleDetail,
  iamApiUrls,
} from '../iam-test-data';

const ROLE_NAME = 'lambda-role';
const ROLE_PATH = `/iam/roles/${ROLE_NAME}`;
const ROLE_API_PATH = iamApiUrls.role(ROLE_NAME);
const POLICIES_API_PATH = `${ROLE_API_PATH}/policies`;

const basicExecution = createAwsPolicy('AWSLambdaBasicExecutionRole', { path: '/service-role/' });
const role = createRoleDetail(ROLE_NAME, {
  description: 'Runs the orders function',
  tags: { team: 'payments' },
});

function mockRoleApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [ROLE_API_PATH]: { body: { role } },
    [POLICIES_API_PATH]: {
      body: {
        policies: [createAttachedPolicy(basicExecution), createInlinePolicy('logs-inline')],
      },
    },
    ...extraRoutes,
  });
}

describe('RoleDetailPage', () => {
  describe('when the role exists', () => {
    it('should show the summary of the role', async () => {
      // Arrange
      mockRoleApi();

      // Act
      renderApp(ROLE_PATH);

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: /lambda-role/ })).toBeVisible();
      expect(await screen.findByText(role.arn)).toBeInTheDocument();
      expect(screen.getByText('1 hour')).toBeInTheDocument();
      expect(screen.getByText('Runs the orders function')).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Tags (1)' })).toBeInTheDocument();
    });

    it('should show the instance profile of a role for EC2', async () => {
      // Arrange
      const instanceProfileArn = `arn:aws:iam::000000000000:instance-profile/${ROLE_NAME}`;
      mockRoleApi({
        [ROLE_API_PATH]: { body: { role: { ...role, instanceProfileArns: [instanceProfileArn] } } },
      });

      // Act
      renderApp(ROLE_PATH);

      // Assert
      expect(await screen.findByText('Instance profile ARN')).toBeInTheDocument();
      expect(screen.getByText(instanceProfileArn)).toBeInTheDocument();
    });

    it('should list managed and inline policies on the Permissions tab', async () => {
      // Arrange
      mockRoleApi();

      // Act
      renderApp(ROLE_PATH);

      // Assert
      const policyLink = await screen.findByRole('link', { name: 'AWSLambdaBasicExecutionRole' });
      expect(policyLink).toHaveAttribute(
        'href',
        `/iam/policies/${encodeURIComponent(basicExecution.arn)}`,
      );
      const inlineRow = screen.getByText('logs-inline').closest('tr');
      expect(inlineRow).not.toBeNull();
      expect(within(inlineRow as HTMLElement).getByText('Customer inline')).toBeInTheDocument();
    });

    it('should detach the selected managed policy when Remove is confirmed', async () => {
      // Arrange
      const user = userEvent.setup();
      const detachPath = `${POLICIES_API_PATH}/${encodeURIComponent(basicExecution.arn)}`;
      const fetchMock = mockRoleApi({ [`DELETE ${detachPath}`]: { status: 204 } });
      renderApp(ROLE_PATH);
      await user.click(
        await screen.findByRole('checkbox', { name: 'Select AWSLambdaBasicExecutionRole' }),
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Remove' }));
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove' }),
      );

      // Assert
      expect(
        await screen.findByText('Removed AWSLambdaBasicExecutionRole from lambda-role.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', detachPath)).toHaveLength(1);
    });

    it('should show the trust policy on the Trust relationships tab', async () => {
      // Arrange
      mockRoleApi();

      // Act
      renderApp(`${ROLE_PATH}?tab=trust-relationships`);

      // Assert
      const trustPolicy = await screen.findByLabelText('Trust policy');
      expect(trustPolicy).toHaveTextContent('"Service": "lambda.amazonaws.com"');
      expect(screen.getByRole('button', { name: 'Edit trust policy' })).toBeInTheDocument();
    });

    it('should save the edited tags from Manage tags', async () => {
      // Arrange
      const user = userEvent.setup();
      const tagsPath = `${ROLE_API_PATH}/tags`;
      const fetchMock = mockRoleApi({ [`PUT ${tagsPath}`]: { status: 204 } });
      renderApp(`${ROLE_PATH}?tab=tags`);
      await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
      const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Add new tag' }));
      const keyInputs = within(dialog).getAllByPlaceholderText('Enter key');
      await user.type(keyInputs[1] as HTMLElement, 'stage');
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText('Tags saved successfully.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', tagsPath)).toEqual([
        { tags: { team: 'payments', stage: '' }, loaded: { team: 'payments' } },
      ]);
    });
  });

  describe('when the role does not exist', () => {
    it('should say so with a link back to the roles', async () => {
      // Arrange
      mockApi({
        [ROLE_API_PATH]: {
          status: 404,
          body: errorBody('NoSuchEntityException', 'The role cannot be found.'),
        },
      });

      // Act
      renderApp(ROLE_PATH);

      // Assert
      expect(await screen.findByText('Role not found')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Go to Roles' })).toHaveAttribute(
        'href',
        '/iam/roles',
      );
    });
  });
});
