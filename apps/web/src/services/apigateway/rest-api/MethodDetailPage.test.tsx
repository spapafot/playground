import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createMockMethod,
  createRestApiDetail,
  createRestMethodDetail,
  createRestResources,
  FUNCTION_ARN,
} from '../apigateway-test-data';
import type { TestInvokeResult } from '../apigateway-types';

const restApi = createRestApiDetail();
const API_PATH = `/api/apigateway/rest-apis/${restApi.id}`;
const RESOURCES_API_PATH = `${API_PATH}/resources`;
const PETS_GET_API_PATH = `${RESOURCES_API_PATH}/pets01/methods/GET`;
const PET_GET_API_PATH = `${RESOURCES_API_PATH}/pet001/methods/GET`;
const methodPath = (resourceId: string, httpMethod: string) =>
  `/apigateway/apis/rest/${restApi.id}/resources/${resourceId}/methods/${httpMethod}`;

const testResult: TestInvokeResult = {
  status: 200,
  body: '{"mock": true}',
  headers: { 'Content-Type': 'application/json' },
  log: 'Execution log for request test-invoke-request\nMethod completed with status: 200',
  latency: 3,
};

function mockMethodApi() {
  return mockApi({
    [API_PATH]: { body: { restApi } },
    [RESOURCES_API_PATH]: { body: { resources: createRestResources() } },
    [PETS_GET_API_PATH]: { body: { method: createRestMethodDetail() } },
    [`DELETE ${PETS_GET_API_PATH}`]: { status: 204 },
    [PET_GET_API_PATH]: { body: { method: createRestMethodDetail(createMockMethod()) } },
    [`POST ${PET_GET_API_PATH}/test`]: { body: { result: testResult } },
  });
}

describe('MethodDetailPage', () => {
  it('should summarize the method execution of a Lambda proxy method', async () => {
    // Arrange
    mockMethodApi();

    // Act
    renderApp(methodPath('pets01', 'GET'));

    // Assert
    expect(
      await screen.findByRole('heading', { name: '/pets - GET - Method execution' }),
    ).toBeVisible();
    expect(screen.getByText('Lambda proxy')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: FUNCTION_ARN })[0]).toHaveAttribute(
      'href',
      '/lambda/functions/orders-handler',
    );
    expect(screen.getByText('Generated based on method and path')).toBeInTheDocument();
    expect(screen.getByText('Authorization: None. API key: Not required.')).toBeInTheDocument();
  });

  it('should show the integration settings on the Integration request tab', async () => {
    // Arrange
    const user = userEvent.setup();
    mockMethodApi();
    renderApp(methodPath('pets01', 'GET'));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Integration request' }));

    // Assert
    expect(await screen.findByText('Lambda proxy integration')).toBeInTheDocument();
    expect(screen.getByText('True')).toBeInTheDocument();
    expect(screen.getByText('Default (29 seconds)')).toBeInTheDocument();
  });

  it('should send a test call with the path parameter, query and headers', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMethodApi();
    renderApp(methodPath('pet001', 'GET'));
    await user.click(await screen.findByRole('tab', { name: 'Test' }));
    await user.type(await screen.findByRole('textbox', { name: /petId/ }), '7');
    await user.type(screen.getByPlaceholderText('param1=value1&param2=value2'), 'a=1');
    await user.type(screen.getByRole('textbox', { name: /^Headers/ }), 'x-test:yes');

    // Act
    await user.click(screen.getByRole('button', { name: 'Test' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Test results' })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${PET_GET_API_PATH}/test`)).toEqual([
      { pathWithQueryString: '/pets/7?a=1', headers: { 'x-test': 'yes' } },
    ]);
    expect(screen.getByText('/pets/7?a=1')).toBeInTheDocument();
    expect(screen.getByText('Status').closest('dt')?.nextElementSibling).toHaveTextContent('200');
    expect(screen.getByLabelText('Log')).toHaveTextContent('Method completed with status: 200');
    expect(screen.getByLabelText('Response body')).toHaveTextContent('"mock": true');
  });

  it('should refuse a header line without a name', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMethodApi();
    renderApp(methodPath('pets01', 'GET'));
    await user.click(await screen.findByRole('tab', { name: 'Test' }));

    // Act
    await user.type(await screen.findByRole('textbox', { name: /^Headers/ }), 'no separator');
    await user.click(screen.getByRole('button', { name: 'Test' }));

    // Assert
    expect(
      await screen.findByText('Enter each header as name:value on its own line.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${PETS_GET_API_PATH}/test`)).toHaveLength(0);
  });

  it('should delete the method and return to its resource', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMethodApi();
    renderApp(methodPath('pets01', 'GET'));
    await screen.findByRole('heading', { name: '/pets - GET - Method execution' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText('Method GET on /pets deleted successfully.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', PETS_GET_API_PATH)).toHaveLength(1);
    expect(await screen.findByRole('heading', { name: 'Resource details' })).toBeVisible();
  });

  it('should say so when the method does not exist', async () => {
    // Arrange
    mockApi({
      [API_PATH]: { body: { restApi } },
      [RESOURCES_API_PATH]: { body: { resources: createRestResources() } },
      [`${RESOURCES_API_PATH}/pets01/methods/PUT`]: {
        status: 404,
        body: errorBody('NotFoundException', 'Invalid Method identifier specified'),
      },
    });

    // Act
    renderApp(methodPath('pets01', 'PUT'));

    // Assert
    expect(await screen.findByText('Method not found')).toBeInTheDocument();
    expect(screen.getByText('The resource /pets has no PUT method.')).toBeInTheDocument();
  });
});
