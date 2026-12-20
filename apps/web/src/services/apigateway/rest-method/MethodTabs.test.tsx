import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createMockMethod,
  createRestApiDetail,
  createRestMethodDetail,
  createRestResources,
} from '../apigateway-test-data';
import type { RestMethodDetail } from '../apigateway-types';
import type { RestAuthorizer } from '../rest-authorizers/rest-authorizers-types';

const restApi = createRestApiDetail();
const API_PATH = `/api/apigateway/rest-apis/${restApi.id}`;
const METHOD_API_PATH = `${API_PATH}/resources/pet001/methods/GET`;
const METHOD_PAGE = `/apigateway/apis/rest/${restApi.id}/resources/pet001/methods/GET`;

const tokenAuthorizer: RestAuthorizer = {
  id: 'auth01',
  name: 'token-check',
  type: 'TOKEN',
  functionArn: null,
  credentials: null,
  identitySource: 'method.request.header.Authorization',
  identityValidationExpression: null,
  resultTtlInSeconds: 300,
  providerArns: [],
};

function mockTabsApi(method: RestMethodDetail = createRestMethodDetail(createMockMethod())) {
  return mockApi({
    [API_PATH]: { body: { restApi } },
    [`${API_PATH}/resources`]: { body: { resources: createRestResources() } },
    [`${API_PATH}/authorizers`]: { body: { authorizers: [tokenAuthorizer] } },
    [METHOD_API_PATH]: { body: { method } },
    [`DELETE ${METHOD_API_PATH}/integration-responses/400`]: { status: 204 },
    [`DELETE ${METHOD_API_PATH}/method-responses/200`]: { status: 204 },
  });
}

describe('REST method tabs', () => {
  it('should show the authorizer, validator and parameters on the Method request tab', async () => {
    // Arrange
    mockTabsApi(
      createRestMethodDetail(createMockMethod({ authorizationType: 'CUSTOM' }), {
        authorizerId: 'auth01',
        requestValidator: 'PARAMETERS',
        operationName: 'GetPet',
        requestParameters: {
          'method.request.path.petId': true,
          'method.request.querystring.expand': false,
        },
      }),
    );

    // Act
    renderApp(METHOD_PAGE);

    // Assert
    expect(await screen.findByText('token-check (Lambda)')).toBeInTheDocument();
    expect(screen.getByText('Validate query string parameters and headers')).toBeInTheDocument();
    expect(screen.getByText('GetPet')).toBeInTheDocument();
    const queryTable = screen.getByRole('table', { name: /URL query string parameters/ });
    expect(within(queryTable).getByText('expand')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit method request' })).toBeEnabled();
  });

  it('should open the tab named in the address', async () => {
    // Arrange
    mockTabsApi();

    // Act
    renderApp(`${METHOD_PAGE}?tab=integration-request`);

    // Assert
    expect(await screen.findByText('Request body passthrough')).toBeInTheDocument();
    expect(screen.getByText('application/json')).toBeInTheDocument();
    expect(screen.getByLabelText('Mapping template application/json')).toHaveTextContent(
      '"statusCode": 200',
    );
  });

  it('should list integration responses and delete one with a success message', async () => {
    // Arrange
    const user = userEvent.setup();
    const method = createRestMethodDetail(createMockMethod());
    method.integrationResponses.push({
      statusCode: '400',
      selectionPattern: '4\\d{2}',
      contentHandling: null,
      headerMappings: {},
      templates: {},
    });
    method.methodResponses.push({ statusCode: '400', headers: {}, models: {} });
    const fetchMock = mockTabsApi(method);
    renderApp(`${METHOD_PAGE}?tab=integration-response`);
    const table = await screen.findByRole('table', { name: /Integration responses/ });

    // Act
    await user.click(within(table).getAllByRole('radio')[1]!);
    await user.click(screen.getByRole('button', { name: 'Delete integration response' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText('Successfully deleted integration response 400.'),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'DELETE', `${METHOD_API_PATH}/integration-responses/400`),
    ).toHaveLength(1);
  });

  it('should say that proxy integrations do not transform responses', async () => {
    // Arrange
    mockTabsApi(createRestMethodDetail());

    // Act
    renderApp(`${METHOD_PAGE}?tab=integration-response`);

    // Assert
    const panel = await screen.findByRole('tabpanel', { name: 'Integration response' });
    expect(
      await within(panel).findByText(
        'Proxy integrations cannot be configured to transform responses.',
      ),
    ).toBeInTheDocument();
  });

  it('should delete a method response with a success message', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTabsApi();
    renderApp(`${METHOD_PAGE}?tab=method-response`);
    const table = await screen.findByRole('table', { name: /Method responses/ });

    // Act
    await user.click(within(table).getByRole('radio'));
    await user.click(screen.getByRole('button', { name: 'Delete method response' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText('Successfully deleted method response 200.'),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'DELETE', `${METHOD_API_PATH}/method-responses/200`),
    ).toHaveLength(1);
  });
});
