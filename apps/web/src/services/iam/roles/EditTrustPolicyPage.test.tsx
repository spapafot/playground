import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createRoleDetail, iamApiUrls, LAMBDA_TRUST_POLICY } from '../iam-test-data';

const ROLE_NAME = 'lambda-role';
const EDIT_PATH = `/iam/roles/${ROLE_NAME}/trust-policy`;
const ROLE_API_PATH = iamApiUrls.role(ROLE_NAME);
const TRUST_POLICY_API_PATH = `${ROLE_API_PATH}/trust-policy`;
const EVENTS_TRUST_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Principal: { Service: 'events.amazonaws.com' }, Action: 'sts:AssumeRole' },
  ],
});

describe('EditTrustPolicyPage', () => {
  it('should prefill the editor with the stored trust policy, pretty-printed', async () => {
    // Arrange
    mockApi({ [ROLE_API_PATH]: { body: { role: createRoleDetail(ROLE_NAME) } } });

    // Act
    renderApp(EDIT_PATH);

    // Assert
    const editor = await screen.findByLabelText('Trust policy');
    expect((editor as HTMLTextAreaElement).value).toContain(
      '        "Principal": {\n                "Service": "lambda.amazonaws.com"',
    );
  });

  it('should send the new trust policy and return to the Trust relationships tab', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [ROLE_API_PATH]: { body: { role: createRoleDetail(ROLE_NAME) } },
      [`PUT ${TRUST_POLICY_API_PATH}`]: { status: 204 },
      [`${ROLE_API_PATH}/policies`]: { body: { policies: [] } },
    });
    renderApp(EDIT_PATH);
    fireEvent.change(await screen.findByLabelText('Trust policy'), {
      target: { value: EVENTS_TRUST_POLICY },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Update policy' }));

    // Assert
    expect(await screen.findByText('Trust policy updated for lambda-role.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', TRUST_POLICY_API_PATH)).toEqual([
      { document: EVENTS_TRUST_POLICY, loaded: LAMBDA_TRUST_POLICY },
    ]);
    expect(await screen.findByRole('tab', { name: 'Trust relationships' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('should show a policy the emulator rejects under the editor', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [ROLE_API_PATH]: { body: { role: createRoleDetail(ROLE_NAME) } },
      [`PUT ${TRUST_POLICY_API_PATH}`]: {
        status: 400,
        body: errorBody('MalformedPolicyDocumentException', 'Unknown field Principals'),
      },
    });
    renderApp(EDIT_PATH);
    fireEvent.change(await screen.findByLabelText('Trust policy'), {
      target: { value: EVENTS_TRUST_POLICY.replace('Principal', 'Principals') },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Update policy' }));

    // Assert
    expect(await screen.findByText('Unknown field Principals')).toBeInTheDocument();
  });

  it('should not send a document that is not valid JSON', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ [ROLE_API_PATH]: { body: { role: createRoleDetail(ROLE_NAME) } } });
    renderApp(EDIT_PATH);
    fireEvent.change(await screen.findByLabelText('Trust policy'), { target: { value: '{' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Update policy' }));

    // Assert
    expect(screen.getByText(/Invalid JSON/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', TRUST_POLICY_API_PATH)).toHaveLength(0);
  });
});
