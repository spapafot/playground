import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createMockMethod,
  createRestApiDetail,
  createRestResources,
} from '../apigateway-test-data';
import { DEFAULT_ALLOW_HEADERS } from './cors-form-model';
import type { CorsSettings } from './rest-cors-api';

const restApi = createRestApiDetail();
const API_PATH = `/api/apigateway/rest-apis/${restApi.id}`;
const CORS_API_PATH = `${API_PATH}/resources/pets01/cors`;
const PAGE = `/apigateway/apis/rest/${restApi.id}/resources/pets01/enable-cors`;

const STORED_CORS: CorsSettings = {
  methods: ['GET'],
  allowHeaders: 'Content-Type',
  allowOrigin: 'https://shop.example.com',
  exposeHeaders: 'X-Request-Id',
  maxAge: 600,
  allowCredentials: true,
};

const EVERY_METHOD_BUT_OPTIONS = ['DELETE', 'GET', 'HEAD', 'PATCH', 'POST', 'PUT'];

/** The resource /pets with other methods than its GET. */
function petsWithMethods(...httpMethods: string[]) {
  return {
    [`${API_PATH}/resources`]: {
      body: {
        resources: createRestResources().map((resource) =>
          resource.id === 'pets01'
            ? {
                ...resource,
                methods: httpMethods.map((httpMethod) => createMockMethod({ httpMethod })),
              }
            : resource,
        ),
      },
    },
  };
}

function mockCorsApi(proxyMethods: string[] = [], overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [API_PATH]: { body: { restApi } },
    [`${API_PATH}/resources`]: { body: { resources: createRestResources() } },
    [CORS_API_PATH]: { body: { cors: null } },
    [`POST ${CORS_API_PATH}`]: {
      body: { cors: { updatedMethods: ['OPTIONS'], proxyMethods } },
    },
    ...overrides,
  });
}

/** The name of a method's checkbox ends with the label of the field. */
function methodCheckbox(method: string): HTMLInputElement {
  return screen.getByRole('checkbox', { name: `${method} Access-Control-Allow-Methods` });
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
        loaded: null,
      },
    ]);
  });

  it('should start from the stored settings and keep them when only the max age changes', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCorsApi([], { [CORS_API_PATH]: { body: { cors: STORED_CORS } } });
    renderApp(PAGE);
    await screen.findByRole('heading', { name: 'Enable CORS' });
    expect(screen.getByRole('textbox', { name: 'Access-Control-Allow-Origin' })).toHaveValue(
      'https://shop.example.com',
    );

    // Act
    await user.click(screen.getByText('Additional settings'));
    await user.type(screen.getByRole('spinbutton', { name: 'Access-Control-Max-Age' }), '0');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully enabled CORS on /pets.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', CORS_API_PATH)).toEqual([
      { ...STORED_CORS, maxAge: 6000, gatewayResponses: [], loaded: STORED_CORS },
    ]);
  });

  it('should list and send every method by its name for a resource with an ANY method', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCorsApi(['ANY'], petsWithMethods('ANY', 'OPTIONS'));
    renderApp(PAGE);
    await screen.findByRole('heading', { name: 'Enable CORS' });

    // Act
    for (const method of [...EVERY_METHOD_BUT_OPTIONS, 'OPTIONS']) {
      expect(methodCheckbox(method)).toBeChecked();
    }
    expect(screen.queryByRole('checkbox', { name: /^ANY / })).not.toBeInTheDocument();
    await user.click(methodCheckbox('DELETE'));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(/ANY uses a proxy integration/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', CORS_API_PATH)).toMatchObject([
      { methods: ['GET', 'HEAD', 'PATCH', 'POST', 'PUT'], loaded: null },
    ]);
  });

  it('should tick only the stored methods of a resource with an ANY method', async () => {
    // Arrange
    mockCorsApi([], {
      ...petsWithMethods('ANY', 'OPTIONS'),
      [CORS_API_PATH]: { body: { cors: { ...STORED_CORS, methods: ['GET', 'PUT'] } } },
    });

    // Act
    renderApp(PAGE);
    await screen.findByRole('heading', { name: 'Enable CORS' });

    // Assert
    const ticked = EVERY_METHOD_BUT_OPTIONS.filter((method) => methodCheckbox(method).checked);
    expect(ticked).toEqual(['GET', 'PUT']);
  });

  it('should keep the typed values after a change elsewhere and save them the second time', async () => {
    // Arrange
    const user = userEvent.setup();
    const newer = {
      ...STORED_CORS,
      allowOrigin: 'https://new.example.com',
      allowHeaders: 'X-New,X-Other',
      maxAge: null,
    };
    const fetchMock = mockCorsApi([], {
      ...changedElsewhere({
        read: CORS_API_PATH,
        save: `POST ${CORS_API_PATH}`,
        before: { cors: STORED_CORS },
        after: { cors: newer },
        saved: { body: { cors: { updatedMethods: ['OPTIONS'], proxyMethods: [] } } },
      }),
    });
    renderApp(PAGE);
    const headers = await screen.findByRole('textbox', { name: 'Access-Control-Allow-Headers' });

    // Act
    await user.type(headers, ',X-Trace');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(
        'The methods or CORS settings of /pets changed since you opened this page',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /It now has Access-Control-Allow-Origin https:\/\/new\.example\.com; Access-Control-Allow-Headers X-New,X-Other; no Access-Control-Max-Age\./,
      ),
    ).toBeVisible();
    expect(headers).toHaveValue('Content-Type,X-Trace');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully enabled CORS on /pets.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', CORS_API_PATH)).toMatchObject([
      { allowHeaders: 'Content-Type,X-Trace', loaded: STORED_CORS },
      { allowHeaders: 'Content-Type,X-Trace', loaded: newer },
    ]);
  });

  it('should leave out a method that was deleted elsewhere when it saves the second time', async () => {
    // Arrange
    const user = userEvent.setup();
    const path = `${API_PATH}/resources`;
    const fetchMock = mockCorsApi([], {
      ...changedElsewhere({
        read: path,
        save: `POST ${CORS_API_PATH}`,
        before: petsWithMethods('GET', 'POST')[path]!.body,
        after: petsWithMethods('POST')[path]!.body,
        saved: { body: { cors: { updatedMethods: ['OPTIONS'], proxyMethods: [] } } },
      }),
    });
    renderApp(PAGE);
    await screen.findByRole('heading', { name: 'Enable CORS' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText(/changed since you opened this page/);
    expect(screen.queryByText(/It now has/)).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /^GET / })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully enabled CORS on /pets.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', CORS_API_PATH)).toMatchObject([
      { methods: ['GET', 'POST'] },
      { methods: ['POST'] },
    ]);
  });

  it('should tick every method of a resource whose stored value is *', async () => {
    // Arrange
    const user = userEvent.setup();
    const stored = { ...STORED_CORS, methods: ['*'], allowCredentials: false };
    const fetchMock = mockCorsApi([], {
      ...petsWithMethods('GET', 'POST', 'OPTIONS'),
      [CORS_API_PATH]: { body: { cors: stored } },
    });
    renderApp(PAGE);

    // Act
    await user.type(
      await screen.findByRole('textbox', { name: 'Access-Control-Allow-Origin' }),
      ':8443',
    );
    expect(methodCheckbox('GET')).toBeChecked();
    expect(methodCheckbox('POST')).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText('Successfully enabled CORS on /pets.');
    expect(getRequestBodies(fetchMock, 'POST', CORS_API_PATH)).toMatchObject([
      { methods: ['GET', 'POST'], allowOrigin: 'https://shop.example.com:8443', loaded: stored },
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
