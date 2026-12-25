import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createFunctionDetail,
  createFunctionPolicy,
  functionApiUrl,
  functionPageRoutes,
} from '../lambda-test-data';
import type { EditablePermission, PolicyStatement } from '../lambda-types';

const FUNCTION_NAME = 'orders-api';
const BASE_PATH = `/lambda/functions/${FUNCTION_NAME}`;
const POLICY_URL = functionApiUrl(FUNCTION_NAME, '/policy');
const STATEMENTS_URL = functionApiUrl(FUNCTION_NAME, '/policy/statements');
const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:orders';
const detail = createFunctionDetail(FUNCTION_NAME);

const snsStatement: PolicyStatement = {
  sid: 'sns-orders',
  effect: 'Allow',
  principal: 'sns.amazonaws.com',
  action: 'lambda:InvokeFunction',
  resource: detail.functionArn,
  condition: JSON.stringify({ ArnLike: { 'AWS:SourceArn': TOPIC_ARN } }),
  editable: {
    principalType: 'service',
    principal: 'sns.amazonaws.com',
    action: 'lambda:InvokeFunction',
    sourceArn: TOPIC_ARN,
    sourceAccount: null,
  },
};

const urlStatement: PolicyStatement = {
  sid: 'FunctionURLAllowPublicAccess',
  effect: 'Allow',
  principal: '*',
  action: 'lambda:InvokeFunctionUrl',
  resource: detail.functionArn,
  condition: JSON.stringify({ StringEquals: { 'lambda:FunctionUrlAuthType': 'NONE' } }),
  editable: null,
};

function policyRoutes(statements: PolicyStatement[]) {
  return {
    ...functionPageRoutes(detail),
    [POLICY_URL]: {
      body: {
        policy: createFunctionPolicy({
          document: statements.length > 0 ? JSON.stringify({ Statement: [] }) : null,
          statements,
        }),
      },
    },
  };
}

describe('Resource-based policy statements', () => {
  it('should open Add permissions from the empty policy', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(policyRoutes([]));
    renderApp(`${BASE_PATH}?tab=configure&subtab=permissions`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Add individual permissions' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Add permissions' })).toBeVisible();
  });

  it('should offer Edit only for statements Add permissions can set', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(policyRoutes([snsStatement, urlStatement]));
    renderApp(`${BASE_PATH}?tab=configure&subtab=permissions`);
    const table = await screen.findByRole('table', { name: 'Resource-based policy statements' });
    const urlRow = await within(table).findByRole('radio', {
      name: 'Select FunctionURLAllowPublicAccess',
    });

    // Act
    await user.click(urlRow);

    // Assert
    expect(screen.getByRole('button', { name: 'Edit statement' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(within(table).getByRole('radio', { name: 'Select sns-orders' }));
    expect(screen.getByRole('button', { name: 'Edit statement' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Copy policy' })).toBeInTheDocument();
  });
});

describe('AddPermissionsPage', () => {
  it('should add a statement for a service and return to Permissions', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...policyRoutes([snsStatement]),
      [`POST ${STATEMENTS_URL}`]: { status: 201, body: { statement: snsStatement } },
    });
    renderApp(`${BASE_PATH}/add/permissions`);
    const statementId = await screen.findByRole('textbox', { name: 'Statement ID' });

    // Act
    await user.type(statementId, 'sns-orders');
    await user.type(screen.getByRole('combobox', { name: 'Principal' }), 'sns.amazonaws.com');
    await user.type(screen.getByRole('textbox', { name: 'Source ARN' }), TOPIC_ARN);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(
        `The statement sns-orders was added to the policy of function ${FUNCTION_NAME}.`,
      ),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', STATEMENTS_URL)).toEqual([
      {
        statementId: 'sns-orders',
        principal: 'sns.amazonaws.com',
        action: 'lambda:InvokeFunction',
        sourceArn: TOPIC_ARN,
      },
    ]);
  });

  it('should add a statement for an account without the source fields', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...policyRoutes([]),
      [`POST ${STATEMENTS_URL}`]: { status: 201, body: { statement: snsStatement } },
    });
    renderApp(`${BASE_PATH}/add/permissions`);
    await user.click(await screen.findByRole('radio', { name: /AWS account/ }));

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Statement ID' }), 'account-1');
    await user.type(screen.getByRole('textbox', { name: 'Principal' }), '000000000000');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(screen.queryByRole('textbox', { name: 'Source ARN' })).not.toBeInTheDocument();
    await screen.findByText(/The statement account-1 was added/);
    expect(getRequestBodies(fetchMock, 'POST', STATEMENTS_URL)).toEqual([
      { statementId: 'account-1', principal: '000000000000', action: 'lambda:InvokeFunction' },
    ]);
  });

  it('should refuse an invalid statement ID without calling the API', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(policyRoutes([]));
    renderApp(`${BASE_PATH}/add/permissions`);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Statement ID' }), 'sns orders');
    await user.type(screen.getByRole('combobox', { name: 'Principal' }), 'sns.amazonaws.com');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      screen.getByText('Use only letters, numbers, hyphens (-) and underscores (_).'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', STATEMENTS_URL)).toEqual([]);
  });

  it('should show a taken statement ID under the field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...policyRoutes([snsStatement]),
      [`POST ${STATEMENTS_URL}`]: {
        status: 409,
        body: errorBody(
          'ResourceConflictException',
          'The statement id (sns-orders) provided already exists.',
        ),
      },
    });
    renderApp(`${BASE_PATH}/add/permissions`);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Statement ID' }), 'sns-orders');
    await user.type(screen.getByRole('combobox', { name: 'Principal' }), 'sns.amazonaws.com');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(
        'A statement with this ID already exists. Enter another statement ID.',
      ),
    ).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name: 'Add permissions' })).toBeVisible();
  });
});

describe('EditPermissionsPage', () => {
  it('should open with the statement and replace it under the same ID', async () => {
    // Arrange
    const user = userEvent.setup();
    const statementUrl = `${STATEMENTS_URL}/sns-orders`;
    const fetchMock = mockApi({
      ...policyRoutes([snsStatement]),
      [`PUT ${statementUrl}`]: { body: { statement: snsStatement } },
    });
    renderApp(`${BASE_PATH}/edit/permissions/sns-orders`);
    const sourceArn = await screen.findByRole('textbox', { name: 'Source ARN' });

    // Act
    await user.clear(sourceArn);
    await user.type(sourceArn, `${TOPIC_ARN}-v2`);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(screen.getByRole('textbox', { name: 'Statement ID' })).toBeDisabled();
    expect(await screen.findByText('The statement sns-orders was updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', statementUrl)).toEqual([
      {
        principal: 'sns.amazonaws.com',
        action: 'lambda:InvokeFunction',
        sourceArn: `${TOPIC_ARN}-v2`,
        loaded: snsStatement.editable,
      },
    ]);
  });

  it('should keep the typed values when the statement changed elsewhere, then replace it', async () => {
    // Arrange
    const user = userEvent.setup();
    const statementUrl = `${STATEMENTS_URL}/sns-orders`;
    const newEditable = {
      ...(snsStatement.editable as EditablePermission),
      sourceAccount: '000000000000',
    };
    const fetchMock = mockApi({
      ...policyRoutes([snsStatement]),
      ...changedElsewhere({
        read: POLICY_URL,
        save: `PUT ${statementUrl}`,
        before: { policy: createFunctionPolicy({ document: '{}', statements: [snsStatement] }) },
        after: {
          policy: createFunctionPolicy({
            document: '{}',
            statements: [{ ...snsStatement, editable: newEditable }],
          }),
        },
        saved: { body: { statement: snsStatement } },
      }),
    });
    renderApp(`${BASE_PATH}/edit/permissions/sns-orders`);
    await user.type(await screen.findByRole('textbox', { name: 'Source ARN' }), '-v2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('The statement sns-orders changed since you opened this page'),
    ).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Source ARN' })).toHaveValue(`${TOPIC_ARN}-v2`);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('The statement sns-orders was updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', statementUrl)).toMatchObject([
      { sourceArn: `${TOPIC_ARN}-v2`, loaded: snsStatement.editable },
      { sourceArn: `${TOPIC_ARN}-v2`, loaded: newEditable },
    ]);
  });

  it('should explain that a statement with other settings cannot be edited', async () => {
    // Arrange
    mockApi(policyRoutes([urlStatement]));

    // Act
    renderApp(`${BASE_PATH}/edit/permissions/FunctionURLAllowPublicAccess`);

    // Assert
    expect(await screen.findByText("This statement can't be edited here")).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });
});
