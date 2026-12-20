import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createRestApiDetail, createRestResources } from '../apigateway-test-data';
import { DEFAULT_ALLOW_HEADERS } from './cors-form-model';

const restApi = createRestApiDetail();
const API_PATH = `/api/apigateway/rest-apis/${restApi.id}`;
const CORS_API_PATH = `${API_PATH}/resources/pets01/cors`;
const PAGE = `/apigateway/apis/rest/${restApi.id}/resources/pets01/enable-cors`;

function mockCorsApi(proxyMethods: string[] = []) {
  return mockApi({
    [API_PATH]: { body: { restApi } },
    [`${API_PATH}/resources`]: { body: { resources: createRestResources() } },
    [`POST ${CORS_API_PATH}`]: {
      body: { cors: { updatedMethods: ['OPTIONS'], proxyMethods } },
    },
  });
}

describe('Enable CORS page', () => {
  it('should send the console defaults with the gateway responses chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCorsApi(['GET']);
    renderApp(PAGE);
    await screen.findByRole('heading', { name: 'Enable CORS' });

    // Act
    await user.click(screen.getByRole('checkbox', { name: /Default 4XX/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(
        'Successfully enabled CORS on /pets. GET uses a proxy integration, so the backend has to send the CORS headers itself.',
      ),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', CORS_API_PATH)).toEqual([
      {
        gatewayResponses: ['DEFAULT_4XX'],
        methods: ['GET'],
        allowHeaders: DEFAULT_ALLOW_HEADERS,
        allowOrigin: '*',
        exposeHeaders: '',
        maxAge: null,
        allowCredentials: false,
      },
    ]);
  });

  it('should refuse credentials with any origin and a quote in a header list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCorsApi();
    renderApp(PAGE);
    await screen.findByRole('heading', { name: 'Enable CORS' });

    // Act
    await user.type(
      screen.getByRole('textbox', { name: 'Access-Control-Allow-Headers' }),
      ",x-'quoted'",
    );
    await user.click(screen.getByText('Additional settings'));
    await user.click(screen.getByRole('checkbox', { name: 'Access-Control-Allow-Credentials' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Values cannot contain single quotes.')).toBeInTheDocument();
    expect(
      screen.getByText('Browsers refuse credentials when the origin is *. Enter an origin.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CORS_API_PATH)).toHaveLength(0);
  });

  it('should open from the resource details', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCorsApi();
    renderApp(`/apigateway/apis/rest/${restApi.id}/resources/pets01`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Enable CORS' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Enable CORS' })).toBeVisible();
    expect(screen.getByText('Resource: /pets')).toBeInTheDocument();
  });
});
