import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import {
  createFunctionDetail,
  createFunctionPolicy,
  functionApiUrl,
  functionPageRoutes,
} from '../lambda-test-data';
import type { ExecutionRole } from './execution-role-api';

const FUNCTION_NAME = 'orders-api';
const PAGE_PATH = `/lambda/functions/${FUNCTION_NAME}?tab=configure&subtab=permissions`;
const functionDetail = createFunctionDetail(FUNCTION_NAME);
const executionRole: ExecutionRole = {
  roleName: 'orders-role',
  roleArn: functionDetail.role,
  trustPolicy: '{"Statement":[{"Action":"sts:AssumeRole"}]}',
  policies: [{ name: 'AWSLambdaBasicExecutionRole', type: 'managed', document: '{"Version":"1"}' }],
  statements: [
    {
      policyName: 'AWSLambdaBasicExecutionRole',
      policyType: 'managed',
      statementIndex: 0,
      effect: 'Allow',
      actions: ['logs:PutLogEvents'],
      resources: ['*'],
    },
  ],
};

function apiRoutes(role: { status?: number; body: unknown } = { body: { executionRole } }) {
  return {
    ...functionPageRoutes(functionDetail),
    [functionApiUrl(FUNCTION_NAME, '/policy')]: { body: { policy: createFunctionPolicy() } },
    [functionApiUrl(FUNCTION_NAME, '/execution-role')]: role,
  };
}

describe('ExecutionRoleContainer', () => {
  it('should summarize what the role allows and name the policy statement', async () => {
    mockApi(apiRoutes());

    renderApp(PAGE_PATH);

    expect(await screen.findByText('Allow: logs:PutLogEvents')).toBeVisible();
    expect(screen.getByText('All resources')).toBeVisible();
    expect(
      screen.getByText('Managed policy AWSLambdaBasicExecutionRole, statement 0'),
    ).toBeVisible();
  });

  it('should show the trust policy and each policy document', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(apiRoutes());
    renderApp(PAGE_PATH);
    await screen.findByText('Allow: logs:PutLogEvents');

    // Act
    await user.click(screen.getByRole('button', { name: 'View role document' }));

    // Assert
    const dialog = screen.getByRole('dialog', { name: 'Role document' });
    expect(within(dialog).getByLabelText('Trust policy')).toHaveTextContent('sts:AssumeRole');
    expect(
      within(dialog).getByLabelText('Managed policy AWSLambdaBasicExecutionRole'),
    ).toBeVisible();
  });

  it('should keep the rest of the section when the role is gone', async () => {
    mockApi(
      apiRoutes({ status: 404, body: errorBody('NoSuchEntity', 'The role cannot be found.') }),
    );

    renderApp(PAGE_PATH);

    expect(await screen.findByText(/The role cannot be found/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'View role document' })).toBeDisabled();
  });
});
