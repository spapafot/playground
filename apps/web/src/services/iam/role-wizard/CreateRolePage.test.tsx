import { fireEvent, screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createAwsPolicy,
  createCustomerPolicy,
  createRoleDetail,
  iamApiUrls,
} from '../iam-test-data';
import {
  CONDITION_POLICY_DOCUMENT,
  LOSSY_CONDITION_EDITS,
  openJsonPolicyEditor,
} from '../policy-form/policy-editor-test-utils';
import { CATALOG_ROUTE } from '../policy-visual/policy-actions-test-data';

const CREATE_ROLE_PATH = '/iam/roles/create';
const ROLE_NAME = 'orders-role';

const administratorAccess = createAwsPolicy('AdministratorAccess');
const ordersPolicy = createCustomerPolicy('orders-policy');
const serviceLinkedPolicy = createAwsPolicy('AWSSupportServiceRolePolicy', {
  path: '/aws-service-role/',
});

function mockWizardApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [iamApiUrls.policies]: {
      body: { policies: [administratorAccess, ordersPolicy, serviceLinkedPolicy] },
    },
    [iamApiUrls.role(ROLE_NAME)]: { body: { role: createRoleDetail(ROLE_NAME) } },
    [`${iamApiUrls.role(ROLE_NAME)}/policies`]: { body: { policies: [] } },
    ...extraRoutes,
  });
}

async function clickNext(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Next' }));
}

async function chooseLambda(user: UserEvent): Promise<void> {
  await user.click(await screen.findByRole('button', { name: /Service or use case/ }));
  await user.click(await screen.findByRole('option', { name: 'Lambda' }));
}

describe('CreateRolePage', () => {
  it('should start with the service that the link names', async () => {
    // Arrange
    mockWizardApi();

    // Act
    renderApp(`${CREATE_ROLE_PATH}?service=ec2`);

    // Assert
    expect(await screen.findByRole('button', { name: /Service or use case/ })).toHaveTextContent(
      'EC2',
    );
  });

  describe('when the user creates a Lambda role with a policy', () => {
    it('should send the generated trust policy, the policy and the name', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        [`POST ${iamApiUrls.roles}`]: { status: 201, body: { role: createRoleDetail(ROLE_NAME) } },
      });
      renderApp(CREATE_ROLE_PATH);
      await chooseLambda(user);
      await clickNext(user);
      await user.click(await screen.findByRole('checkbox', { name: 'Select AdministratorAccess' }));
      await clickNext(user);
      await user.type(await screen.findByLabelText('Role name'), ROLE_NAME);

      // Act
      await user.click(screen.getByRole('button', { name: 'Create role' }));

      // Assert
      expect(await screen.findByText(`Role ${ROLE_NAME} created.`)).toBeInTheDocument();
      const [body] = getRequestBodies(fetchMock, 'POST', iamApiUrls.roles) as {
        trustPolicy: string;
      }[];
      expect(body).toMatchObject({
        roleName: ROLE_NAME,
        description: 'Allows Lambda functions to call AWS services on your behalf.',
        policyArns: [administratorAccess.arn],
      });
      expect(JSON.parse(body?.trustPolicy ?? '')).toMatchObject({
        Statement: [{ Principal: { Service: ['lambda.amazonaws.com'] } }],
      });
      expect(await screen.findByRole('heading', { level: 1, name: /orders-role/ })).toBeVisible();
    });
  });

  describe('when a create fails and the retry succeeds', () => {
    it('should replace the failure flash with the success', async () => {
      // Arrange
      const user = userEvent.setup();
      const failure = 'Actions/Conditions must be prefaced by a vendor, e.g., iam, sdb, ec2, etc.';
      let attempts = 0;
      mockWizardApi({
        [`POST ${iamApiUrls.roles}`]: () => {
          attempts += 1;
          return attempts === 1
            ? { status: 400, body: errorBody('MalformedPolicyDocumentException', failure) }
            : { status: 201, body: { role: createRoleDetail(ROLE_NAME) } };
        },
      });
      renderApp(CREATE_ROLE_PATH);
      await chooseLambda(user);
      await clickNext(user);
      await clickNext(user);
      await user.type(await screen.findByLabelText('Role name'), ROLE_NAME);
      await user.click(screen.getByRole('button', { name: 'Create role' }));
      expect(await screen.findByText('Failed to create role')).toBeVisible();

      // Act
      await user.click(screen.getByRole('button', { name: 'Create role' }));

      // Assert
      expect(await screen.findByText(`Role ${ROLE_NAME} created.`)).toBeVisible();
      expect(screen.queryByText('Failed to create role')).not.toBeInTheDocument();
    });
  });

  describe('when the user creates an inline policy in step 2', () => {
    it('should send the inline policy instead of managed policies', async () => {
      // Arrange
      const user = userEvent.setup();
      const document = JSON.stringify({
        Version: '2012-10-17',
        Statement: [{ Effect: 'Allow', Action: 'logs:*', Resource: '*' }],
      });
      const fetchMock = mockWizardApi({
        [`POST ${iamApiUrls.roles}`]: { status: 201, body: { role: createRoleDetail(ROLE_NAME) } },
      });
      renderApp(CREATE_ROLE_PATH);
      await chooseLambda(user);
      await clickNext(user);
      await user.click(await screen.findByRole('checkbox', { name: 'Select AdministratorAccess' }));
      await user.click(screen.getByRole('radio', { name: /Create inline policy/ }));
      fireEvent.change(await openJsonPolicyEditor(), {
        target: { value: document },
      });
      await clickNext(user);
      expect(await screen.findByText('Enter a policy name.')).toBeVisible();
      await user.type(screen.getByLabelText('Policy name'), 'logs-access');
      await clickNext(user);
      await user.type(await screen.findByLabelText('Role name'), ROLE_NAME);
      expect(screen.getByText('Customer inline')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Create role' }));

      // Assert
      expect(await screen.findByText(`Role ${ROLE_NAME} created.`)).toBeInTheDocument();
      const [body] = getRequestBodies(fetchMock, 'POST', iamApiUrls.roles);
      expect(body).toMatchObject({ inlinePolicy: { policyName: 'logs-access', document } });
      expect(body).not.toHaveProperty('policyArns');
    });

    it.each(LOSSY_CONDITION_EDITS)(
      'should stay on the permissions while %s',
      async (_title, edit, message) => {
        // Arrange
        const user = userEvent.setup();
        mockWizardApi(CATALOG_ROUTE);
        renderApp(CREATE_ROLE_PATH);
        await chooseLambda(user);
        await clickNext(user);
        await user.click(await screen.findByRole('radio', { name: /Create inline policy/ }));
        fireEvent.change(await openJsonPolicyEditor(), {
          target: { value: CONDITION_POLICY_DOCUMENT },
        });
        await user.type(screen.getByLabelText('Policy name'), 'queue-access');
        await user.click(screen.getByRole('button', { name: 'Visual' }));
        await screen.findByRole('textbox', { name: 'Condition value 1' });

        // Act
        await edit(user);
        await clickNext(user);

        // Assert
        expect(screen.getByText(message)).toBeVisible();
        expect(screen.queryByLabelText('Role name')).not.toBeInTheDocument();
      },
    );
  });

  describe('when the user sets a permissions boundary', () => {
    it('should send the boundary and list it in the review', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        [`POST ${iamApiUrls.roles}`]: { status: 201, body: { role: createRoleDetail(ROLE_NAME) } },
      });
      renderApp(CREATE_ROLE_PATH);
      await chooseLambda(user);
      await clickNext(user);
      await user.click(await screen.findByRole('button', { name: /Set permissions boundary/ }));
      await user.click(
        screen.getByRole('radio', {
          name: 'Use a permissions boundary to control the maximum role permissions',
        }),
      );
      await user.click(await screen.findByRole('radio', { name: 'Select orders-policy' }));
      await clickNext(user);
      await user.type(await screen.findByLabelText('Role name'), ROLE_NAME);
      expect(screen.getByText('Permissions boundary')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Create role' }));

      // Assert
      expect(await screen.findByText(`Role ${ROLE_NAME} created.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', iamApiUrls.roles)[0]).toMatchObject({
        permissionsBoundaryArn: ordersPolicy.arn,
      });
    });

    it('should word the boundary section as the console does for a role', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi();
      renderApp(CREATE_ROLE_PATH);
      await chooseLambda(user);
      await clickNext(user);

      // Act
      await user.click(await screen.findByRole('button', { name: /Set permissions boundary/ }));

      // Assert
      expect(
        screen.getByText(/maximum permissions this role can have\. This is not a common setting/),
      ).toBeVisible();
      expect(
        screen.getByRole('radio', { name: 'Create role without a permissions boundary' }),
      ).toBeChecked();
      expect(screen.queryByRole('checkbox', { name: /Use a permissions boundary/ })).toBeNull();
    });

    it('should ask for a policy when the boundary is turned on without one', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi();
      renderApp(CREATE_ROLE_PATH);
      await chooseLambda(user);
      await clickNext(user);
      await user.click(await screen.findByRole('button', { name: /Set permissions boundary/ }));
      await user.click(
        screen.getByRole('radio', {
          name: 'Use a permissions boundary to control the maximum role permissions',
        }),
      );

      // Act
      await clickNext(user);

      // Assert
      expect(
        await screen.findByText('Choose a policy to use as the permissions boundary.'),
      ).toBeInTheDocument();
    });
  });

  describe('when the user moves through the steps', () => {
    it('should require a service before leaving step 1', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi();
      renderApp(CREATE_ROLE_PATH);
      await screen.findByRole('button', { name: /Service or use case/ });

      // Act
      await clickNext(user);

      // Assert
      expect(screen.getByText('Choose a service or use case.')).toBeInTheDocument();
    });

    it('should not offer service-linked role policies in Add permissions', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi();
      renderApp(CREATE_ROLE_PATH);
      await chooseLambda(user);

      // Act
      await clickNext(user);

      // Assert
      expect(await screen.findByRole('link', { name: 'orders-policy' })).toBeInTheDocument();
      expect(screen.queryByText('AWSSupportServiceRolePolicy')).not.toBeInTheDocument();
    });

    it('should show the selected policies and the trust policy on the review step', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi();
      renderApp(CREATE_ROLE_PATH);
      await chooseLambda(user);
      await clickNext(user);
      await user.click(await screen.findByRole('checkbox', { name: 'Select orders-policy' }));

      // Act
      await clickNext(user);

      // Assert
      expect(await screen.findByText('Permissions policy summary')).toBeInTheDocument();
      expect(screen.getByText('Customer managed')).toBeInTheDocument();
      expect(screen.getByLabelText('Trust policy')).toHaveTextContent('lambda.amazonaws.com');
    });

    it('should send a custom trust policy as written', async () => {
      // Arrange
      const user = userEvent.setup();
      const customPolicy = '{"Version":"2012-10-17","Statement":[]}';
      const fetchMock = mockWizardApi({
        [`POST ${iamApiUrls.roles}`]: { status: 201, body: { role: createRoleDetail(ROLE_NAME) } },
      });
      renderApp(CREATE_ROLE_PATH);
      await user.click(await screen.findByRole('radio', { name: /Custom trust policy/ }));
      fireEvent.change(await screen.findByLabelText('Custom trust policy document'), {
        target: { value: customPolicy },
      });
      await clickNext(user);
      await clickNext(user);
      await user.type(await screen.findByLabelText('Role name'), ROLE_NAME);

      // Act
      await user.click(screen.getByRole('button', { name: 'Create role' }));

      // Assert
      await screen.findByText(`Role ${ROLE_NAME} created.`);
      expect(getRequestBodies(fetchMock, 'POST', iamApiUrls.roles)).toEqual([
        { roleName: ROLE_NAME, trustPolicy: customPolicy },
      ]);
    });
  });

  describe('when the role name is taken', () => {
    it('should show the API message under Role name', async () => {
      // Arrange
      const user = userEvent.setup();
      mockWizardApi({
        [`POST ${iamApiUrls.roles}`]: {
          status: 409,
          body: errorBody(
            'EntityAlreadyExistsException',
            'Role with name orders-role already exists.',
          ),
        },
      });
      renderApp(CREATE_ROLE_PATH);
      await chooseLambda(user);
      await clickNext(user);
      await clickNext(user);
      await user.type(await screen.findByLabelText('Role name'), ROLE_NAME);

      // Act
      await user.click(screen.getByRole('button', { name: 'Create role' }));

      // Assert
      expect(
        await screen.findByText('Role with name orders-role already exists.'),
      ).toBeInTheDocument();
    });
  });

  describe('when the role trusts an identity provider', () => {
    const OIDC_ARN = 'arn:aws:iam::000000000000:oidc-provider/token.example.com';
    const PROVIDERS_URL = '/api/iam/identity-providers';

    it('should trust the chosen OpenID Connect provider and audience', async () => {
      const user = userEvent.setup();
      const fetchMock = mockWizardApi({
        [PROVIDERS_URL]: {
          body: {
            identityProviders: [
              { arn: OIDC_ARN, name: 'token.example.com', type: 'OIDC', createDate: null },
            ],
          },
        },
        [`${PROVIDERS_URL}/${encodeURIComponent(OIDC_ARN)}`]: {
          body: {
            identityProvider: {
              arn: OIDC_ARN,
              name: 'token.example.com',
              type: 'OIDC',
              createDate: null,
              url: 'https://token.example.com',
              audiences: ['app-1'],
              thumbprints: [],
              tags: {},
            },
          },
        },
        [`POST ${iamApiUrls.roles}`]: { status: 201, body: { role: createRoleDetail(ROLE_NAME) } },
      });
      renderApp(CREATE_ROLE_PATH);

      await user.click(await screen.findByRole('radio', { name: /Web identity/ }));
      await user.click(await screen.findByRole('button', { name: /Identity provider/ }));
      await user.click(await screen.findByRole('option', { name: 'token.example.com' }));
      await user.click(await screen.findByRole('button', { name: /Audience/ }));
      await user.click(await screen.findByRole('option', { name: 'app-1' }));
      await clickNext(user);
      await clickNext(user);
      await user.type(await screen.findByLabelText('Role name'), ROLE_NAME);
      await user.click(screen.getByRole('button', { name: 'Create role' }));

      expect(await screen.findByText(`Role ${ROLE_NAME} created.`)).toBeInTheDocument();
      const [body] = getRequestBodies(fetchMock, 'POST', iamApiUrls.roles) as {
        trustPolicy: string;
      }[];
      expect(JSON.parse(body?.trustPolicy ?? '')).toMatchObject({
        Statement: [
          {
            Principal: { Federated: OIDC_ARN },
            Condition: { StringEquals: { 'token.example.com:aud': 'app-1' } },
          },
        ],
      });
    });
  });
});
