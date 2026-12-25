import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createHttpApiDetail } from '../apigateway-test-data';
import type { HttpApiDetail } from '../apigateway-types';

const configuredApi = createHttpApiDetail({
  cors: {
    allowOrigins: ['https://app.example.com'],
    allowHeaders: ['content-type'],
    allowMethods: ['GET', 'POST'],
    exposeHeaders: [],
    maxAge: 300,
    allowCredentials: true,
  },
});
const API_PATH = `/api/apigateway/http-apis/${configuredApi.id}`;
const CORS_PATH = `/apigateway/apis/http/${configuredApi.id}/cors`;

function mockCorsApi(api: HttpApiDetail) {
  return mockApi({
    [API_PATH]: { body: { api } },
    [`DELETE ${API_PATH}/cors`]: { status: 204 },
    [`PUT ${API_PATH}/cors`]: { body: { api } },
  });
}

describe('HttpCorsPage', () => {
  it('should say that nothing is allowed when the API has no CORS configuration', async () => {
    // Arrange
    mockCorsApi(createHttpApiDetail());

    // Act
    renderApp(CORS_PATH);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cross-Origin Resource Sharing' }),
    ).toBeVisible();
    expect(screen.getByText('No Origins are allowed')).toBeInTheDocument();
    expect(screen.getByText('No headers are allowed')).toBeInTheDocument();
    expect(screen.getByText('No Methods are allowed')).toBeInTheDocument();
    expect(screen.getByText('No Expose Headers are allowed')).toBeInTheDocument();
    expect(screen.getByText('0 Seconds')).toBeInTheDocument();
    expect(screen.getByText('NO')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Stage: -' })).toBeDisabled();
  });

  it('should show the configured values', async () => {
    // Arrange
    mockCorsApi(configuredApi);

    // Act
    renderApp(CORS_PATH);

    // Assert
    expect(await screen.findByText('https://app.example.com')).toBeInTheDocument();
    expect(screen.getByText('POST')).toBeInTheDocument();
    expect(screen.getByText('300 Seconds')).toBeInTheDocument();
    expect(screen.getByText('YES')).toBeInTheDocument();
  });

  it('should clear the CORS configuration after confirming', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCorsApi(configuredApi);
    renderApp(CORS_PATH);
    await screen.findByText('https://app.example.com');

    // Act
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Clear' }));

    // Assert
    expect(
      await screen.findByText('Successfully cleared the CORS configuration of orders-api.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', `${API_PATH}/cors`)).toHaveLength(1);
  });
});

describe('ConfigureCorsPage', () => {
  it('should save the edited configuration with one value per line', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCorsApi(configuredApi);
    renderApp(`${CORS_PATH}/configure`);
    const origins = await screen.findByRole('textbox', { name: 'Access-Control-Allow-Origin' });

    // Act
    fireEvent.change(origins, {
      target: { value: 'https://app.example.com\n\nhttp://localhost:3000 ' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Access-Control-Expose-Headers' }), {
      target: { value: 'x-request-id' },
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully configured CORS for orders-api.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${API_PATH}/cors`)).toEqual([
      {
        allowOrigins: ['https://app.example.com', 'http://localhost:3000'],
        exposeHeaders: ['x-request-id'],
        loaded: {
          allowOrigins: ['https://app.example.com'],
          allowHeaders: ['content-type'],
          allowMethods: ['GET', 'POST'],
          exposeHeaders: [],
        },
      },
    ]);
  });

  it('should send nothing when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCorsApi(configuredApi);
    renderApp(`${CORS_PATH}/configure`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('https://app.example.com')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${API_PATH}/cors`)).toEqual([]);
  });

  it('should refuse credentials while every origin is allowed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCorsApi(configuredApi);
    renderApp(`${CORS_PATH}/configure`);
    const origins = await screen.findByRole('textbox', { name: 'Access-Control-Allow-Origin' });

    // Act
    fireEvent.change(origins, { target: { value: '*' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(/Credentials cannot be allowed/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${API_PATH}/cors`)).toHaveLength(0);
  });

  it('should refuse an origin without a scheme and a max age over one day', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCorsApi(createHttpApiDetail());
    renderApp(`${CORS_PATH}/configure`);
    const origins = await screen.findByRole('textbox', { name: 'Access-Control-Allow-Origin' });

    // Act
    fireEvent.change(origins, { target: { value: 'example.com' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Access-Control-Max-Age' }), {
      target: { value: '90000' },
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(/Enter each origin as a URL/)).toBeInTheDocument();
    expect(screen.getByText(/Enter a whole number of seconds from 0 to 86400/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${API_PATH}/cors`)).toHaveLength(0);
  });
});
