import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createApiSummary,
  createHttpApiDetail,
  createRestApiDetail,
  createRestResources,
} from '../apigateway-test-data';
import { EXAMPLE_REST_API_DEFINITION } from './import-model';

const IMPORTS_API = '/api/apigateway/imports';
const REST_APIS_API = '/api/apigateway/rest-apis';
const restApi = createRestApiDetail({ name: 'pets-api' });
const httpApi = createHttpApiDetail({ name: 'orders' });
const YAML_DEFINITION = 'openapi: 3.0.1\ninfo:\n  title: pets-api\n  version: "1"\npaths: {}\n';
const JSON_DEFINITION = '{"openapi":"3.0.1","info":{"title":"orders","version":"1"},"paths":{}}';

function mockImportApi() {
  return mockApi({
    [`POST ${IMPORTS_API}/rest`]: { status: 201, body: { restApi, warnings: [] } },
    [`POST ${IMPORTS_API}/http`]: {
      status: 201,
      body: { api: httpApi, warnings: ["No integration defined for route 'GET /orders'"] },
    },
    [`POST ${REST_APIS_API}`]: { status: 201, body: { restApi } },
    [`${REST_APIS_API}/${restApi.id}`]: { body: { restApi } },
    [`${REST_APIS_API}/${restApi.id}/resources`]: { body: { resources: createRestResources() } },
    '/api/apigateway/apis': {
      body: { apis: [createApiSummary('shop', 'REST'), createApiSummary('orders', 'HTTP')] },
    },
  });
}

describe('Choose an API type', () => {
  it('should open Create REST API with the Import API tile chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    mockImportApi();
    renderApp('/apigateway/apis/create');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Import REST API' }));

    // Assert
    expect(await screen.findByRole('radio', { name: /Import API/ })).toBeChecked();
    expect(screen.getByRole('textbox', { name: 'API definition' })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('My REST API')).not.toBeInTheDocument();
  });
});

describe('Import HTTP API page', () => {
  it('should refuse YAML, then import JSON and list the warnings', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockImportApi();
    renderApp('/apigateway/apis/create/http/import');
    const editor = await screen.findByLabelText('OpenAPI 3 definition');
    fireEvent.change(editor, { target: { value: YAML_DEFINITION } });
    await user.click(screen.getByRole('button', { name: 'Import API' }));
    expect(
      await screen.findByText(
        'Enter the definition as JSON. The emulator cannot import YAML for HTTP APIs.',
      ),
    ).toBeInTheDocument();

    // Act
    fireEvent.change(editor, { target: { value: JSON_DEFINITION } });
    await user.click(screen.getByRole('button', { name: 'Import API' }));

    // Assert
    expect(
      await screen.findByText(`Successfully imported API orders (${httpApi.id}).`),
    ).toBeInTheDocument();
    expect(screen.getByText("No integration defined for route 'GET /orders'")).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${IMPORTS_API}/http`)).toEqual([
      { body: JSON_DEFINITION, failOnWarnings: false },
    ]);
  });
});

describe('Create REST API page', () => {
  it('should import a YAML definition with the chosen endpoint type', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockImportApi();
    renderApp('/apigateway/apis/create/rest?type=import');
    await user.click(await screen.findByRole('button', { name: 'Create API' }));
    expect(await screen.findByText('Enter an OpenAPI definition.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'API definition' }), {
      target: { value: YAML_DEFINITION },
    });
    await user.click(screen.getByRole('button', { name: /^Endpoint type/ }));
    await user.click(await screen.findByRole('option', { name: 'Edge-optimized' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create API' }));

    // Assert
    expect(
      await screen.findByText(`Successfully imported REST API pets-api (${restApi.id}).`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${IMPORTS_API}/rest`)).toEqual([
      { body: YAML_DEFINITION, endpointType: 'EDGE', failOnWarnings: false },
    ]);
  });

  it('should replace earlier import failures with the success flash', async () => {
    // Arrange
    const user = userEvent.setup();
    let importCalls = 0;
    mockApi({
      [`POST ${IMPORTS_API}/rest`]: () => {
        importCalls += 1;
        return importCalls < 3
          ? {
              status: 400,
              body: errorBody('BadRequestException', `Invalid definition ${importCalls}`),
            }
          : { status: 201, body: { restApi, warnings: [] } };
      },
      [`${REST_APIS_API}/${restApi.id}`]: { body: { restApi } },
      [`${REST_APIS_API}/${restApi.id}/resources`]: { body: { resources: createRestResources() } },
    });
    renderApp('/apigateway/apis/create/rest?type=import');
    fireEvent.change(await screen.findByRole('textbox', { name: 'API definition' }), {
      target: { value: YAML_DEFINITION },
    });
    await user.click(screen.getByRole('button', { name: 'Create API' }));
    expect(await screen.findByText('Invalid definition 1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create API' }));
    expect(await screen.findByText('Invalid definition 2')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Create API' }));

    // Assert
    expect(
      await screen.findByText(`Successfully imported REST API pets-api (${restApi.id}).`),
    ).toBeInTheDocument();
    expect(screen.queryByText('Failed to import REST API')).not.toBeInTheDocument();
    expect(screen.queryByText(/Invalid definition/)).not.toBeInTheDocument();
  });

  it('should create the example API from its definition', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockImportApi();
    renderApp('/apigateway/apis/create/rest');
    await user.click(await screen.findByRole('radio', { name: /Example API/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create API' }));

    // Assert
    expect(await screen.findByText(/Successfully imported REST API/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${IMPORTS_API}/rest`)).toEqual([
      { body: EXAMPLE_REST_API_DEFINITION, endpointType: 'REGIONAL', failOnWarnings: false },
    ]);
  });

  it('should ask for the API to clone, then create the copy from it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockImportApi();
    renderApp('/apigateway/apis/create/rest?type=clone');
    await user.type(await screen.findByPlaceholderText('My REST API'), 'shop-copy');
    await user.click(screen.getByRole('button', { name: 'Create API' }));
    expect(await screen.findByText('Choose an API to clone.')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: /^Clone from API/ }));
    await user.click(await screen.findByRole('option', { name: /shop/ }));
    await user.click(screen.getByRole('button', { name: 'Create API' }));

    // Assert
    expect(await screen.findByText(/Successfully created REST API/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', REST_APIS_API)).toEqual([
      {
        name: 'shop-copy',
        endpointType: 'REGIONAL',
        ipAddressType: 'ipv4',
        cloneFrom: 'shopid01',
      },
    ]);
  });
});
