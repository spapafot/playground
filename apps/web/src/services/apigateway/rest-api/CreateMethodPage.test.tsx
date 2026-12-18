import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createMockMethod,
  createRestApiDetail,
  createRestMethodDetail,
  createRestResources,
  FUNCTION_ARN,
  lambdaFunctionOptions,
} from '../apigateway-test-data';

const restApi = createRestApiDetail();
const API_PATH = `/api/apigateway/rest-apis/${restApi.id}`;
const RESOURCES_API_PATH = `${API_PATH}/resources`;
const LAMBDA_FUNCTIONS_API_PATH = '/api/lambda/functions';
const createPath = (resourceId: string) =>
  `/apigateway/apis/rest/${restApi.id}/resources/${resourceId}/create-method`;
const methodsApiPath = (resourceId: string) => `${RESOURCES_API_PATH}/${resourceId}/methods`;

type User = ReturnType<typeof userEvent.setup>;

function mockCreateMethodApi(options: { functionsAvailable?: boolean } = {}) {
  const { functionsAvailable = true } = options;
  return mockApi({
    [API_PATH]: { body: { restApi } },
    [RESOURCES_API_PATH]: { body: { resources: createRestResources() } },
    [LAMBDA_FUNCTIONS_API_PATH]: functionsAvailable
      ? { body: { functions: lambdaFunctionOptions } }
      : { status: 404, body: errorBody('NotFound', 'Route not found.') },
    [`POST ${methodsApiPath('root01')}`]: {
      status: 201,
      body: { method: createRestMethodDetail() },
    },
    [`${methodsApiPath('root01')}/POST`]: {
      body: { method: createRestMethodDetail(createMockMethod({ httpMethod: 'POST' })) },
    },
    [`${methodsApiPath('root01')}/GET`]: { body: { method: createRestMethodDetail() } },
    '/api/apigateway/vpc-links/rest': {
      body: {
        vpcLinks: [
          {
            id: 'vl0001',
            name: 'internal-link',
            description: null,
            targetArns: [],
            status: 'AVAILABLE',
            statusMessage: null,
          },
        ],
      },
    },
  });
}

async function chooseMethodType(user: User, method: string): Promise<void> {
  await user.click(await screen.findByRole('button', { name: /^Method type/ }));
  await user.click(await screen.findByRole('option', { name: method }));
}

describe('CreateMethodPage', () => {
  it('should create a Lambda proxy method from a typed function name', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateMethodApi({ functionsAvailable: false });
    renderApp(createPath('root01'));
    await chooseMethodType(user, 'GET');

    // Act
    await user.type(screen.getByRole('combobox', { name: /Lambda function/ }), 'orders-handler');
    await user.click(screen.getByRole('button', { name: 'Create method' }));

    // Assert
    expect(await screen.findByText('Method GET created on /.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', methodsApiPath('root01'))).toEqual([
      {
        httpMethod: 'GET',
        integration: {
          type: 'lambda',
          functionArn: FUNCTION_ARN,
          proxy: true,
          grantPermission: true,
        },
      },
    ]);
  });

  it('should create a mock method', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateMethodApi();
    renderApp(createPath('root01'));
    await chooseMethodType(user, 'POST');

    // Act
    await user.click(screen.getByRole('radio', { name: /^Mock/ }));
    await user.click(screen.getByRole('button', { name: 'Create method' }));

    // Assert
    expect(await screen.findByText('Method POST created on /.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', methodsApiPath('root01'))).toEqual([
      { httpMethod: 'POST', integration: { type: 'mock' } },
    ]);
  });

  it('should send an HTTP integration with its method and URL', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateMethodApi();
    renderApp(createPath('root01'));
    await chooseMethodType(user, 'GET');
    await user.click(screen.getByRole('radio', { name: /^HTTP/ }));

    // Act
    await user.click(screen.getByRole('checkbox', { name: /^HTTP proxy integration/ }));
    await user.type(screen.getByPlaceholderText('Enter an endpoint URL'), 'https://example.com');
    await user.click(screen.getByRole('button', { name: 'Create method' }));

    // Assert
    await screen.findByText('Method GET created on /.');
    expect(getRequestBodies(fetchMock, 'POST', methodsApiPath('root01'))).toEqual([
      {
        httpMethod: 'GET',
        integration: { type: 'http', method: 'GET', url: 'https://example.com', proxy: true },
      },
    ]);
  });

  it('should send an AWS service integration with its action and role', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateMethodApi();
    renderApp(createPath('root01'));
    await chooseMethodType(user, 'GET');
    await user.click(screen.getByRole('radio', { name: /^AWS service/ }));

    // Act
    await user.click(screen.getByRole('button', { name: /^AWS service/ }));
    await user.click(await screen.findByRole('option', { name: 'Simple Queue Service (SQS)' }));
    await user.type(screen.getByRole('textbox', { name: 'Action name' }), 'SendMessage');
    await user.type(
      screen.getByRole('textbox', { name: /Execution role/ }),
      'arn:aws:iam::000000000000:role/apigateway-sqs',
    );
    await user.click(screen.getByRole('button', { name: 'Create method' }));

    // Assert
    await screen.findByText('Method GET created on /.');
    expect(getRequestBodies(fetchMock, 'POST', methodsApiPath('root01'))).toEqual([
      {
        httpMethod: 'GET',
        integration: {
          type: 'aws',
          service: 'sqs',
          subdomain: '',
          method: 'POST',
          actionType: 'action',
          actionValue: 'SendMessage',
          roleArn: 'arn:aws:iam::000000000000:role/apigateway-sqs',
        },
      },
    ]);
  });

  it('should send a VPC link integration with the chosen link', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateMethodApi();
    renderApp(createPath('root01'));
    await chooseMethodType(user, 'GET');
    await user.click(screen.getByRole('radio', { name: /^VPC link/ }));

    // Act
    await user.click(screen.getByRole('button', { name: /^VPC link/ }));
    await user.click(await screen.findByRole('option', { name: /internal-link/ }));
    await user.type(
      screen.getByPlaceholderText('Enter an endpoint URL'),
      'http://internal.example',
    );
    await user.click(screen.getByRole('button', { name: 'Create method' }));

    // Assert
    await screen.findByText('Method GET created on /.');
    expect(getRequestBodies(fetchMock, 'POST', methodsApiPath('root01'))).toEqual([
      {
        httpMethod: 'GET',
        integration: {
          type: 'vpc-link',
          method: 'GET',
          url: 'http://internal.example',
          proxy: false,
          vpcLinkId: 'vl0001',
        },
      },
    ]);
  });

  it('should require a method type and a valid function', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateMethodApi();
    renderApp(createPath('root01'));
    await screen.findByRole('button', { name: /^Method type/ });

    // Act
    await user.click(screen.getByRole('button', { name: 'Create method' }));

    // Assert
    expect(await screen.findByText('Choose a method type.')).toBeInTheDocument();
    expect(screen.getByText('Choose a Lambda function or enter its ARN.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', methodsApiPath('root01'))).toHaveLength(0);
  });

  it('should disable the method types the resource already has', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateMethodApi();
    renderApp(createPath('pets01'));

    // Act
    await user.click(await screen.findByRole('button', { name: /^Method type/ }));

    // Assert
    expect(await screen.findByRole('option', { name: /^GET/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('option', { name: 'POST' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should offer the functions the Lambda service lists', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateMethodApi();
    renderApp(createPath('root01'));

    // Act
    await user.click(await screen.findByRole('combobox', { name: /Lambda function/ }));

    // Assert
    expect(await screen.findByRole('option', { name: /orders-handler/ })).toBeInTheDocument();
  });

  it('should say so when the resource does not exist', async () => {
    // Arrange
    mockCreateMethodApi();

    // Act
    renderApp(createPath('missing1'));

    // Assert
    expect(await screen.findByText('Resource not found')).toBeInTheDocument();
  });
});
