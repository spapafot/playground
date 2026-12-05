import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createFunctionDetail, functionPageRoutes, roleArn } from '../lambda-test-data';

const CREATE_PATH = '/lambda/functions/create';
const CREATE_API = '/api/lambda/functions';

function submitButton(): HTMLElement {
  const buttons = screen.getAllByRole('button', { name: 'Create Event Function' });
  const submit = buttons.find((button) => button.getAttribute('type') === 'submit');
  if (!submit) throw new Error('No submit button');
  return submit;
}

describe('CreateFunctionPage', () => {
  it('should create a Node.js function with a new role by default and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const detail = createFunctionDetail('orders-api');
    const fetchMock = mockApi({
      [`POST ${CREATE_API}`]: { status: 201, body: { function: detail } },
      ...functionPageRoutes(detail),
    });
    renderApp(CREATE_PATH);
    await screen.findByRole('heading', { level: 1, name: /Create Event Function/ });

    // Act
    await user.type(screen.getByPlaceholderText('myFunctionName'), 'orders-api');
    await user.click(submitButton());

    // Assert
    expect(await screen.findByText(/Successfully created the function orders-api\./)).toBeVisible();
    expect(await screen.findByRole('heading', { level: 1, name: 'orders-api' })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', CREATE_API)).toEqual([
      {
        functionName: 'orders-api',
        runtime: 'nodejs26.x',
        architecture: 'x86_64',
        executionRole: { type: 'create' },
      },
    ]);
  });

  it('should show the name constraint as an error for a name with spaces', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp(CREATE_PATH);
    await screen.findByRole('heading', { level: 1, name: /Create Event Function/ });

    // Act
    await user.type(screen.getByPlaceholderText('myFunctionName'), 'bad name');
    await user.click(submitButton());

    // Assert
    expect(screen.getByPlaceholderText('myFunctionName')).toHaveAttribute('aria-invalid', 'true');
    expect(getRequestBodies(fetchMock, 'POST', CREATE_API)).toEqual([]);
  });

  it('should send ARM64 and a typed role ARN when IAM cannot list roles', async () => {
    // Arrange
    const user = userEvent.setup();
    const existingRole = roleArn('my-role');
    const fetchMock = mockApi({
      [`POST ${CREATE_API}`]: { status: 201, body: { function: createFunctionDetail('worker') } },
      ...functionPageRoutes(createFunctionDetail('worker')),
    });
    renderApp(CREATE_PATH);
    await screen.findByRole('heading', { level: 1, name: /Create Event Function/ });
    await user.type(screen.getByPlaceholderText('myFunctionName'), 'worker');
    await user.click(screen.getByRole('button', { name: /Additional settings/ }));

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'ARM64 architecture' }));
    await user.click(screen.getByRole('checkbox', { name: 'Custom execution role' }));
    expect(submitButton()).toBeDisabled();
    await user.type(await screen.findByRole('textbox', { name: 'Role ARN' }), existingRole);
    await user.click(submitButton());

    // Assert
    await screen.findByRole('heading', { level: 1, name: 'worker' });
    expect(getRequestBodies(fetchMock, 'POST', CREATE_API)).toEqual([
      {
        functionName: 'worker',
        runtime: 'nodejs26.x',
        architecture: 'arm64',
        executionRole: { type: 'existing', roleArn: existingRole },
      },
    ]);
  });

  it('should pick the role from the IAM list when it can be read', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      '/api/iam/roles': { body: { roles: [{ roleName: 'my-role', arn: roleArn('my-role') }] } },
      [`POST ${CREATE_API}`]: { status: 201, body: { function: createFunctionDetail('worker') } },
      ...functionPageRoutes(createFunctionDetail('worker')),
    });
    renderApp(CREATE_PATH);
    await screen.findByRole('heading', { level: 1, name: /Create Event Function/ });
    await user.type(screen.getByPlaceholderText('myFunctionName'), 'worker');
    await user.click(screen.getByRole('button', { name: /Additional settings/ }));
    await user.click(screen.getByRole('checkbox', { name: 'Custom execution role' }));

    // Act
    await user.click(await screen.findByRole('button', { name: /^Execution role/ }));
    await user.click(await screen.findByRole('option', { name: 'my-role' }));
    await user.click(submitButton());

    // Assert
    await screen.findByRole('heading', { level: 1, name: 'worker' });
    expect(getRequestBodies(fetchMock, 'POST', CREATE_API)[0]).toMatchObject({
      executionRole: { type: 'existing', roleArn: roleArn('my-role') },
    });
  });

  it('should stay on the form and show the error when the name is taken', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`POST ${CREATE_API}`]: {
        status: 409,
        body: errorBody('ResourceConflictException', 'A function named orders-api already exists.'),
      },
    });
    renderApp(CREATE_PATH);
    await screen.findByRole('heading', { level: 1, name: /Create Event Function/ });

    // Act
    await user.type(screen.getByPlaceholderText('myFunctionName'), 'orders-api');
    await user.click(submitButton());

    // Assert
    expect(
      await screen.findByText('A function named orders-api already exists.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Create Event Function/ })).toBeVisible();
  });
});
