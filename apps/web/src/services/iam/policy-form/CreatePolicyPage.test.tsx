import { fireEvent, screen } from '@testing-library/react';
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
import { DEFAULT_POLICY_DOCUMENT } from './policy-form-model';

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
    const editor = (await screen.findByLabelText('Policy editor')) as HTMLTextAreaElement;
    expect(editor.value).toBe(DEFAULT_POLICY_DOCUMENT);
    expect(screen.getByText('6042 of 6144 characters remaining')).toBeInTheDocument();
  });

  it('should create the policy with its name, description and document', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi({ status: 201, body: { policy: ordersPolicy } });
    renderApp(CREATE_POLICY_PATH);
    fireEvent.change(await screen.findByLabelText('Policy editor'), {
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

  it('should go back to the editor with the message when the document is rejected', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateApi({
      status: 400,
      body: errorBody('MalformedPolicyDocumentException', 'Policy statement must contain actions.'),
    });
    renderApp(CREATE_POLICY_PATH);
    await screen.findByLabelText('Policy editor');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(await screen.findByLabelText('Policy name'), 'orders-policy');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create policy' }));

    // Assert
    expect(await screen.findByText('Policy statement must contain actions.')).toBeVisible();
    expect(screen.getByLabelText('Policy editor')).toBeVisible();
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
    fireEvent.change(await screen.findByLabelText('Policy editor'), {
      target: { value: LOGS_POLICY_DOCUMENT },
    });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(await screen.findByLabelText('Policy name'), 'orders-policy');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create policy' }));

    // Assert
    expect(await screen.findByText('A policy called orders-policy already exists.')).toBeVisible();
  });

  it('should not leave the editor while the JSON is invalid', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp(CREATE_POLICY_PATH);
    fireEvent.change(await screen.findByLabelText('Policy editor'), { target: { value: '{' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(screen.getByLabelText('Policy editor')).toBeVisible();
    expect(screen.queryByLabelText('Policy name')).not.toBeInTheDocument();
  });
});

describe('EditPolicyPage', () => {
  it('should save the edited document as a new default version', async () => {
    // Arrange
    const user = userEvent.setup();
    const versionsPath = `${iamApiUrls.policy(ordersPolicy.arn)}/versions`;
    const fetchMock = mockApi({
      [iamApiUrls.policy(ordersPolicy.arn)]: { body: { policy: createPolicyDetail(ordersPolicy) } },
      [versionsPath]: { body: { versions: [createPolicyVersion('v1', true)] } },
      [`POST ${versionsPath}`]: { status: 201, body: { version: createPolicyVersion('v2', true) } },
    });
    renderApp(`/iam/policies/${encodeURIComponent(ordersPolicy.arn)}/edit`);
    const editor = (await screen.findByLabelText('Policy editor')) as HTMLTextAreaElement;
    expect(editor.value).toContain('"Action": "logs:*"');
    fireEvent.change(editor, { target: { value: '{"Version":"2012-10-17","Statement":[]}' } });
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Policy orders-policy updated with version v2.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', versionsPath)).toEqual([
      { document: '{"Version":"2012-10-17","Statement":[]}', setAsDefault: true },
    ]);
  });
});
