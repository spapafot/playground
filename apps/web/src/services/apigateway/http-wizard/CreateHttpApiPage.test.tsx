import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { doubleClickNext } from '../../../test/double-click';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createHttpApiDetail, FUNCTION_ARN, lambdaFunctionOptions } from '../apigateway-test-data';

const WIZARD_PATH = '/apigateway/apis/create/http';
const CREATE_API_PATH = '/api/apigateway/http-apis';
const LAMBDA_FUNCTIONS_PATH = '/api/lambda/functions';
const createdApi = createHttpApiDetail({ id: 'newapi0001', name: 'orders-api' });

type User = ReturnType<typeof userEvent.setup>;

function mockWizardApi(lambdaResponse = { body: { functions: lambdaFunctionOptions } }) {
  return mockApi({
    [LAMBDA_FUNCTIONS_PATH]: lambdaResponse,
    [`POST ${CREATE_API_PATH}`]: { status: 201, body: { api: createdApi } },
    [`/api/apigateway/http-apis/${createdApi.id}`]: { body: { api: createdApi } },
    [`/api/apigateway/http-apis/${createdApi.id}/stages`]: { body: { stages: [] } },
  });
}

async function fillStepOne(user: User, functionText: string): Promise<void> {
  await user.type(await screen.findByRole('textbox', { name: 'API name' }), 'orders-api');
  await user.click(screen.getByRole('button', { name: 'Add integration' }));
  // The FormField label names the picker, so the first one belongs to integration 1
  const [functionInput] = screen.getAllByRole('combobox', { name: /Lambda function/ });
  await user.type(functionInput as HTMLElement, functionText);
}

describe('CreateHttpApiPage', () => {
  it('should show the captured steps and the Integrations section of step 1', async () => {
    // Arrange
    mockWizardApi();

    // Act
    renderApp(WIZARD_PATH);

    // Assert
    expect(await screen.findByRole('heading', { name: 'API details' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Integrations/ })).toHaveTextContent('(0)');
    expect(screen.getByRole('radio', { name: /IPv4/ })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Review and create' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument();
  });

  it('should keep the user on step 1 until the API has a name', async () => {
    // Arrange
    const user = userEvent.setup();
    mockWizardApi();
    renderApp(WIZARD_PATH);
    await screen.findByRole('heading', { name: 'API details' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(await screen.findByText('Enter an API name.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'API details' })).toBeInTheDocument();
  });

  it('should propose a route per integration and create the API with what the steps hold', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi();
    renderApp(WIZARD_PATH);
    await fillStepOne(user, 'orders-handler');

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));
    const pathInput = await screen.findByRole('textbox', { name: 'Resource path 1' });
    expect(pathInput).toHaveValue('/orders-handler');
    await user.clear(pathInput);
    await user.type(pathInput, '/orders');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('textbox', { name: '$default 0 Name' })).toHaveValue('$default');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('ANY /orders → orders-handler (Lambda)')).toBeInTheDocument();
    expect(screen.getByText('orders-handler (Lambda)')).toBeInTheDocument();
    expect(screen.getByText('$default (Auto-deploy: enabled)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText('Successfully created API orders-api (newapi0001).'),
    ).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'POST', CREATE_API_PATH) as {
      integrations: { key: string }[];
    }[];
    const integrationKey = body?.integrations[0]?.key;
    expect(body).toEqual({
      name: 'orders-api',
      ipAddressType: 'ipv4',
      integrations: [
        { key: integrationKey, type: 'lambda', functionArn: FUNCTION_ARN, grantPermission: true },
      ],
      routes: [{ method: 'ANY', path: '/orders', integrationKey }],
      stages: [{ name: '$default', autoDeploy: true }],
    });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'orders-api' }),
    ).toBeInTheDocument();
  });

  it('should create nothing for a double click on "Next" before the review', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi();
    renderApp(WIZARD_PATH);
    await fillStepOne(user, 'orders-handler');
    await user.click(screen.getByRole('button', { name: 'Review and create' }));
    await user.click(await screen.findByRole('button', { name: 'Previous' }));

    // Act
    await doubleClickNext('Create');

    // Assert
    expect(await screen.findByRole('button', { name: 'Create' })).toBeEnabled();
    expect(getRequestBodies(fetchMock, 'POST', CREATE_API_PATH)).toEqual([]);
  });

  it('should skip to the review from step 1 with "Review and create"', async () => {
    // Arrange
    const user = userEvent.setup();
    mockWizardApi();
    renderApp(WIZARD_PATH);
    await fillStepOne(user, 'orders-handler');

    // Act
    await user.click(screen.getByRole('button', { name: 'Review and create' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'API name and integrations' })).toBeVisible();
    expect(screen.getByText('ANY /orders-handler → orders-handler (Lambda)')).toBeInTheDocument();
  });

  it('should accept a typed function when the Lambda function list is not available', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi({
      status: 404,
      body: errorBody('NotFound', 'Route not found.'),
    } as never);
    renderApp(WIZARD_PATH);
    await fillStepOne(user, 'legacy-function');
    expect(
      await screen.findByText(/The Lambda function list is not available/),
    ).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Review and create' }));
    await user.click(await screen.findByRole('button', { name: 'Create' }));

    // Assert
    await screen.findByText('Successfully created API orders-api (newapi0001).');
    const [body] = getRequestBodies(fetchMock, 'POST', CREATE_API_PATH) as {
      integrations: { functionArn: string }[];
    }[];
    expect(body?.integrations[0]?.functionArn).toBe(
      'arn:aws:lambda:us-east-1:000000000000:function:legacy-function',
    );
  });

  it('should report a failed create and stay on the review step', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [LAMBDA_FUNCTIONS_PATH]: { body: { functions: [] } },
      [`POST ${CREATE_API_PATH}`]: {
        status: 400,
        body: errorBody('BadRequestException', 'Invalid ARN specified in the request'),
      },
    });
    renderApp(WIZARD_PATH);
    await user.type(await screen.findByRole('textbox', { name: 'API name' }), 'orders-api');

    // Act
    await user.click(screen.getByRole('button', { name: 'Review and create' }));
    await user.click(await screen.findByRole('button', { name: 'Create' }));

    // Assert
    const flash = await screen.findByText('Failed to create API orders-api');
    expect(
      within(flash.closest('[role="region"]') ?? document.body).getByText(
        'Invalid ARN specified in the request',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'API name and integrations' })).toBeVisible();
  });
});
