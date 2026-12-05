import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createAttachedPolicy,
  createAwsPolicy,
  createCustomerPolicy,
  createRoleDetail,
  iamApiUrls,
} from '../iam-test-data';

const ROLE_NAME = 'lambda-role';
const POLICIES_API_PATH = `${iamApiUrls.role(ROLE_NAME)}/policies`;
const attached = createAwsPolicy('AWSLambdaBasicExecutionRole', { path: '/service-role/' });
const ordersPolicy = createCustomerPolicy('orders-policy');

describe('AttachPoliciesPage', () => {
  it('should offer the policies not attached yet and attach the selected one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [iamApiUrls.policies]: { body: { policies: [attached, ordersPolicy] } },
      [POLICIES_API_PATH]: { body: { policies: [createAttachedPolicy(attached)] } },
      [`POST ${POLICIES_API_PATH}`]: { status: 204 },
      [iamApiUrls.role(ROLE_NAME)]: { body: { role: createRoleDetail(ROLE_NAME) } },
    });
    renderApp(`/iam/roles/${ROLE_NAME}/attach`);
    expect(
      await screen.findByRole('heading', { name: `Attach permission policies to ${ROLE_NAME}` }),
    ).toBeVisible();
    expect(await screen.findByRole('link', { name: 'orders-policy' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'AWSLambdaBasicExecutionRole' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Add permissions' })).toBeDisabled();

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Select orders-policy' }));
    await user.click(screen.getByRole('button', { name: 'Add permissions' }));

    // Assert
    expect(await screen.findByText('Policy was successfully attached to role.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', POLICIES_API_PATH)).toEqual([
      { policyArns: [ordersPolicy.arn] },
    ]);
  });
});
