import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createCustomerPolicy,
  createPolicyDetail,
  createPolicyVersion,
  iamApiUrls,
  LOGS_POLICY_DOCUMENT,
} from '../iam-test-data';
import { CATALOG_ROUTE } from '../policy-visual/policy-actions-test-data';
import { DEFAULT_POLICY_DOCUMENT } from './policy-form-model';
import {
  CONDITION_POLICY_DOCUMENT,
  LOSSY_CONDITION_EDITS,
  openJsonPolicyEditor,
} from './policy-editor-test-utils';

const CREATE_POLICY_PATH = '/iam/policies/create';
const ordersPolicy = createCustomerPolicy('orders-policy');

function mockCreateApi(createResponse: Parameters<typeof mockApi>[0][string]) {
  return mockApi({
    [`POST ${iamApiUrls.policies}`]: createResponse,
    [iamApiUrls.policy(ordersPolicy.arn)]: { body: { policy: createPolicyDetail(ordersPolicy) } },
    [`${iamApiUrls.policy(ordersPolicy.arn)}/versions`]: {
      body: { versions: [createPolicyVersion('v1', true)] },
    },
  });
}

describe('CreatePolicyPage', () => {
  it('should start from the console default document', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp(CREATE_POLICY_PATH);

    // Assert
    const editor = await openJsonPolicyEditor();
    expect(editor.value).toBe(DEFAULT_POLICY_DOCUMENT);
    expect(screen.getByText('6042 of 6144 characters remaining')).toBeInTheDocument();
  });

  it('should create the policy with its name, description and document', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi({ status: 201, body: { policy: ordersPolicy } });
    renderApp(CREATE_POLICY_PATH);
    fireEvent.change(await openJsonPolicyEditor(), {
      target: { value: LOGS_POLICY_DOCUMENT },
    });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(await screen.findByLabelText('Policy name'), 'orders-policy');
    await user.type(screen.getByLabelText('Description'), 'Orders access');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create policy' }));

    // Assert
    expect(await screen.findByText('Policy orders-policy created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', iamApiUrls.policies)).toEqual([
      { policyName: 'orders-policy', document: LOGS_POLICY_DOCUMENT, description: 'Orders access' },
    ]);
  });

  it('should go back to the JSON editor with the message and a flash when the document is rejected', async () => {
    // Arrange
    const user = userEvent.setup();
    const rejection = 'Actions/Conditions must be prefaced by a vendor, e.g., iam, sdb, ec2, etc.';
    mockCreateApi({
      status: 400,
      body: errorBody('MalformedPolicyDocumentException', rejection),
    });
    renderApp(CREATE_POLICY_PATH);
    fireEvent.change(await openJsonPolicyEditor(), { target: { value: LOGS_POLICY_DOCUMENT } });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(await screen.findByLabelText('Policy name'), 'orders-policy');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create policy' }));

    // Assert
    expect(await screen.findByText('Failed to create policy')).toBeVisible();
    expect(screen.getAllByText(rejection)).toHaveLength(2);
    expect(screen.getByLabelText('Policy editor')).toBeVisible();
  });

  it('should keep Next on step 1 while a JSON statement has no actions', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi({ status: 201, body: { policy: ordersPolicy } });
    renderApp(CREATE_POLICY_PATH);
    await openJsonPolicyEditor();

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(
      await screen.findByText('Statement 1 has no actions. Add an Action or NotAction element.'),
    ).toBeVisible();
    expect(screen.queryByLabelText('Policy name')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', iamApiUrls.policies)).toEqual([]);
  });

  it('should keep Next on step 1 while a visual statement has no service', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ ...CATALOG_ROUTE });
    renderApp(CREATE_POLICY_PATH);
    await screen.findByRole('button', { name: /Statement 1/ });

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(await screen.findByText('Choose a service.')).toBeVisible();
    expect(screen.getByText('Statement 1: choose a service.')).toBeVisible();
    expect(screen.queryByLabelText('Policy name')).not.toBeInTheDocument();
  });

  it('should keep Next on step 1 while a visual statement has no resources', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(CATALOG_ROUTE);
    renderApp(CREATE_POLICY_PATH);
    await user.click(await screen.findByRole('button', { name: /Choose a service/ }));
    await user.click(await screen.findByRole('option', { name: /^CloudWatch Logs/ }));
    await user.click(screen.getByRole('checkbox', { name: /All CloudWatch Logs actions/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(screen.getByText('Statement 1: add an ARN, or choose All.')).toBeVisible();
    expect(screen.queryByLabelText('Policy name')).not.toBeInTheDocument();
  });

  it.each(LOSSY_CONDITION_EDITS)(
    'should keep Next on step 1 while %s',
    async (_title, edit, message) => {
      // Arrange
      const user = userEvent.setup();
      mockApi(CATALOG_ROUTE);
      renderApp(CREATE_POLICY_PATH);
      fireEvent.change(await openJsonPolicyEditor(), {
        target: { value: CONDITION_POLICY_DOCUMENT },
      });
      await user.click(screen.getByRole('button', { name: 'Visual' }));
      await screen.findByRole('textbox', { name: 'Condition value 1' });

      // Act
      await edit(user);
      await user.click(screen.getByRole('button', { name: 'Next' }));

      // Assert
      expect(screen.getByText(message)).toBeVisible();
      expect(
        screen.getByText('Statement 1: complete or remove the rows with an error.'),
      ).toBeVisible();
      expect(screen.getByRole('textbox', { name: 'Condition value 2' })).toBeValid();
      expect(screen.queryByLabelText('Policy name')).not.toBeInTheDocument();
      // The JSON keeps every condition meanwhile, and says why Next is still refused
      const editor = await openJsonPolicyEditor();
      expect(JSON.parse(editor.value)).toEqual(JSON.parse(CONDITION_POLICY_DOCUMENT));
      expect(
        screen.getByText(/^Statement 1 has rows in the visual editor that are not complete/),
      ).toBeVisible();
    },
  );

  it('should keep the Visual mode when a create fails and replace the failure on a retry', async () => {
    // Arrange
    const user = userEvent.setup();
    let attempts = 0;
    mockApi({
      ...CATALOG_ROUTE,
      [`POST ${iamApiUrls.policies}`]: () => {
        attempts += 1;
        return attempts === 1
          ? {
              status: 400,
              body: errorBody('MalformedPolicyDocumentException', 'Policy is not valid.'),
            }
          : { status: 201, body: { policy: ordersPolicy } };
      },
      [iamApiUrls.policy(ordersPolicy.arn)]: {
        body: { policy: createPolicyDetail(ordersPolicy) },
      },
    });
    renderApp(CREATE_POLICY_PATH);
    await user.click(await screen.findByRole('button', { name: /Choose a service/ }));
    await user.click(await screen.findByRole('option', { name: /^CloudWatch Logs/ }));
    await user.click(screen.getByRole('checkbox', { name: /All CloudWatch Logs actions/ }));
    await user.click(screen.getByRole('radio', { name: 'All' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(await screen.findByLabelText('Policy name'), 'orders-policy');
    await user.click(screen.getByRole('button', { name: 'Create policy' }));
    expect(await screen.findByText('Failed to create policy')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Visual' })).toHaveAttribute('aria-pressed', 'true');

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Create policy' }));

    // Assert
    expect(await screen.findByText('Policy orders-policy created.')).toBeVisible();
    expect(screen.queryByText('Failed to create policy')).not.toBeInTheDocument();
  });

  it('should show a taken name under Policy name', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateApi({
      status: 409,
      body: errorBody(
        'EntityAlreadyExistsException',
        'A policy called orders-policy already exists.',
      ),
    });
    renderApp(CREATE_POLICY_PATH);
    fireEvent.change(await openJsonPolicyEditor(), {
      target: { value: LOGS_POLICY_DOCUMENT },
    });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(await screen.findByLabelText('Policy name'), 'orders-policy');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create policy' }));

    // Assert
    expect(await screen.findByText('Failed to create policy')).toBeVisible();
    expect(screen.getAllByText('A policy called orders-policy already exists.')).toHaveLength(2);
  });

  it('should not leave the editor while the JSON is invalid', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp(CREATE_POLICY_PATH);
    fireEvent.change(await openJsonPolicyEditor(), { target: { value: '{' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(screen.getByLabelText('Policy editor')).toBeVisible();
    expect(screen.queryByLabelText('Policy name')).not.toBeInTheDocument();
  });
});

describe('EditPolicyPage', () => {
  const versionsPath = `${iamApiUrls.policy(ordersPolicy.arn)}/versions`;

  it.each(LOSSY_CONDITION_EDITS)(
    'should save only once every condition is complete when %s',
    async (_title, edit, message) => {
      // Arrange
      const user = userEvent.setup();
      const policy = {
        ...createPolicyDetail(ordersPolicy),
        document: CONDITION_POLICY_DOCUMENT,
      };
      const fetchMock = mockApi({
        ...CATALOG_ROUTE,
        [iamApiUrls.policy(ordersPolicy.arn)]: { body: { policy } },
        [versionsPath]: { body: { versions: [createPolicyVersion('v1', true)] } },
        [`POST ${versionsPath}`]: {
          status: 201,
          body: { version: createPolicyVersion('v2', true) },
        },
      });
      renderApp(`/iam/policies/${encodeURIComponent(ordersPolicy.arn)}/edit`);
      await screen.findByRole('textbox', { name: 'Condition value 1' });

      // Act
      await edit(user);
      await user.click(screen.getByRole('button', { name: 'Next' }));

      // Assert
      expect(screen.getByText(message)).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();

      // Act: the row goes away, and with it only its own condition
      const added = screen.queryByRole('textbox', { name: 'Condition key 3' });
      const key = added ?? screen.getByRole('textbox', { name: 'Condition key 1' });
      const row = within(key.closest<HTMLElement>('[role="group"]')!);
      await user.click(row.getByRole('button', { name: 'Remove' }));
      await user.click(screen.getByRole('radio', { name: 'Deny' }));
      await user.click(screen.getByRole('button', { name: 'Next' }));
      await user.click(await screen.findByRole('button', { name: 'Save changes' }));

      // Assert
      await screen.findByText('Policy orders-policy updated with version v2.');
      const [saved] = getRequestBodies(fetchMock, 'POST', versionsPath) as { document: string }[];
      const expected = JSON.parse(CONDITION_POLICY_DOCUMENT) as {
        Statement: { Effect: string; Condition: Record<string, unknown> }[];
      };
      expected.Statement[0]!.Effect = 'Deny';
      if (!added) delete expected.Statement[0]!.Condition.IpAddress;
      expect(JSON.parse(saved?.document ?? '')).toEqual(expected);
    },
  );

  it('should save the edited document as a new default version', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [iamApiUrls.policy(ordersPolicy.arn)]: { body: { policy: createPolicyDetail(ordersPolicy) } },
      [versionsPath]: { body: { versions: [createPolicyVersion('v1', true)] } },
      [`POST ${versionsPath}`]: { status: 201, body: { version: createPolicyVersion('v2', true) } },
    });
    renderApp(`/iam/policies/${encodeURIComponent(ordersPolicy.arn)}/edit`);
    const editor = await openJsonPolicyEditor();
    expect(editor.value).toContain('"Action": "logs:*"');
    fireEvent.change(editor, { target: { value: '{"Version":"2012-10-17","Statement":[]}' } });
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Policy orders-policy updated with version v2.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', versionsPath)).toEqual([
      {
        document: '{"Version":"2012-10-17","Statement":[]}',
        setAsDefault: true,
        loaded: { defaultVersionId: 'v1' },
      },
    ]);
  });
});
