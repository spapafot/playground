import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createHttpApiDetail, createHttpStage, createRestApiDetail } from '../apigateway-test-data';

const httpApi = createHttpApiDetail({ description: 'Orders' });
const HTTP_API_PATH = `/api/apigateway/http-apis/${httpApi.id}`;
const restApi = createRestApiDetail({ binaryMediaTypes: ['image/png'] });
const REST_API_PATH = `/api/apigateway/rest-apis/${restApi.id}`;

describe('Edit API page (HTTP)', () => {
  it('should save the name, clear the description and turn the default endpoint off', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [HTTP_API_PATH]: { body: { api: httpApi } },
      [`PUT ${HTTP_API_PATH}`]: { body: { api: httpApi } },
      [`${HTTP_API_PATH}/stages`]: { body: { stages: [] } },
      [`${HTTP_API_PATH}/tags`]: { body: { tags: {} } },
    });
    renderApp(`/apigateway/apis/http/${httpApi.id}/edit`);
    const nameInput = await screen.findByRole('textbox', { name: 'API name' });

    // Act
    await user.clear(nameInput);
    await user.type(nameInput, 'orders-v2');
    await user.clear(screen.getByRole('textbox', { name: /Description/ }));
    await user.click(screen.getByRole('checkbox', { name: /Active/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated API orders-v2.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', HTTP_API_PATH)).toEqual([
      { name: 'orders-v2', description: '', disableExecuteApiEndpoint: true },
    ]);
  });

  it('should open with the stored settings and not turn the default endpoint on again', async () => {
    // Arrange
    const user = userEvent.setup();
    let stored = httpApi;
    const fetchMock = mockApi({
      [HTTP_API_PATH]: () => ({ body: { api: stored } }),
      [`PUT ${HTTP_API_PATH}`]: { body: { api: httpApi } },
      [`${HTTP_API_PATH}/stages`]: { body: { stages: [] } },
      [`${HTTP_API_PATH}/tags`]: { body: { tags: {} } },
    });
    renderApp(`/apigateway/apis/http/${httpApi.id}`);
    const edit = await screen.findByRole('button', { name: 'Edit API' });
    stored = { ...httpApi, disableExecuteApiEndpoint: true };

    // Act
    await user.click(edit);
    const nameInput = await screen.findByRole('textbox', { name: 'API name' });
    expect(screen.getByRole('checkbox', { name: /Active/ })).not.toBeChecked();
    await user.type(nameInput, '2');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(`Successfully updated API ${httpApi.name}2.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', HTTP_API_PATH)).toEqual([
      { name: `${httpApi.name}2` },
    ]);
  });

  it('should refuse an empty name', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ [HTTP_API_PATH]: { body: { api: httpApi } } });
    renderApp(`/apigateway/apis/http/${httpApi.id}/edit`);

    // Act
    await user.clear(await screen.findByRole('textbox', { name: 'API name' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Enter an API name.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', HTTP_API_PATH)).toHaveLength(0);
  });
});

describe('Export page', () => {
  const downloads: string[] = [];

  beforeEach(() => {
    downloads.length = 0;
    URL.createObjectURL = () => 'blob:export';
    URL.revokeObjectURL = () => undefined;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(URL, 'createObjectURL');
    Reflect.deleteProperty(URL, 'revokeObjectURL');
  });

  it('should download the YAML definition of a stage', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [HTTP_API_PATH]: { body: { api: httpApi } },
      [`${HTTP_API_PATH}/stages`]: { body: { stages: [createHttpStage({ name: 'dev' })] } },
      [`${HTTP_API_PATH}/export?outputType=YAML&includeExtensions=false&stageName=dev`]: {
        body: { definition: 'openapi: 3.0.1\n' },
      },
    });
    renderApp(`/apigateway/apis/http/${httpApi.id}/export`);
    await screen.findByRole('heading', { name: 'Export' });

    // Act
    await user.click(screen.getByRole('button', { name: /Source/ }));
    await user.click(await screen.findByRole('option', { name: /dev/ }));
    await user.click(screen.getByRole('checkbox', { name: /Include API Gateway extensions/ }));
    await user.click(screen.getByRole('radio', { name: 'YAML' }));
    await user.click(screen.getByRole('button', { name: 'Download' }));

    // Assert
    await vi.waitFor(() => expect(downloads).toEqual([`${httpApi.name}-dev-oas30.yaml`]));
    expect(screen.queryByRole('button', { name: 'Stage: -' })).not.toBeInTheDocument();
  });

  it('should ask for a source first', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [HTTP_API_PATH]: { body: { api: httpApi } },
      [`${HTTP_API_PATH}/stages`]: { body: { stages: [] } },
    });
    renderApp(`/apigateway/apis/http/${httpApi.id}/export`);
    await screen.findByRole('heading', { name: 'Export' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Download' }));

    // Assert
    expect(await screen.findByText('Choose what to export.')).toBeInTheDocument();
    expect(downloads).toEqual([]);
  });
});

describe('Edit API settings page (REST)', () => {
  function mockRestApi() {
    return mockApi({
      [REST_API_PATH]: { body: { restApi } },
      [`PUT ${REST_API_PATH}/settings`]: { body: { restApi } },
      [`${REST_API_PATH}/tags`]: { body: { tags: {} } },
    });
  }

  it('should save compression, the API key source and a new binary media type', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockRestApi();
    renderApp(`/apigateway/apis/rest/${restApi.id}/settings/edit`);
    await screen.findByRole('heading', { name: 'Edit API settings' });

    // Act
    await user.click(screen.getByRole('button', { name: /API key source/ }));
    await user.click(await screen.findByRole('option', { name: /Authorizer/ }));
    await user.click(screen.getByRole('checkbox', { name: /Turn on/ }));
    fireEvent.change(screen.getByRole('spinbutton', { name: /Minimum body size/ }), {
      target: { value: '1024' },
    });
    await user.click(screen.getByRole('button', { name: 'Add binary media type' }));
    await user.type(screen.getByRole('textbox', { name: 'Media type 2' }), 'application/pdf');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the settings of ${restApi.name}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${REST_API_PATH}/settings`)).toEqual([
      {
        apiKeySource: 'AUTHORIZER',
        minimumCompressionSize: 1024,
        binaryMediaTypes: ['image/png', 'application/pdf'],
        loaded: { binaryMediaTypes: ['image/png'] },
      },
    ]);
  });

  it('should send nothing when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockRestApi();
    renderApp(`/apigateway/apis/rest/${restApi.id}/settings/edit`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('button', { name: 'Edit API settings' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${REST_API_PATH}/settings`)).toEqual([]);
  });

  it('should refuse a media type without a slash and a size above 10 MiB', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockRestApi();
    renderApp(`/apigateway/apis/rest/${restApi.id}/settings/edit`);
    await screen.findByRole('heading', { name: 'Edit API settings' });

    // Act
    await user.click(screen.getByRole('checkbox', { name: /Turn on/ }));
    fireEvent.change(screen.getByRole('spinbutton', { name: /Minimum body size/ }), {
      target: { value: '99999999' },
    });
    await user.click(screen.getByRole('button', { name: 'Add binary media type' }));
    await user.type(screen.getByRole('textbox', { name: 'Media type 2' }), 'pdf');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Enter a whole number of bytes from 0 to 10485760.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Enter a media type such as image/png.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${REST_API_PATH}/settings`)).toHaveLength(0);
  });

  it('should show the settings with an Edit action on the API settings page', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [REST_API_PATH]: {
        body: {
          restApi: { ...restApi, minimumCompressionSize: 512, disableExecuteApiEndpoint: true },
        },
      },
      [`${REST_API_PATH}/tags`]: { body: { tags: {} } },
    });
    renderApp(`/apigateway/apis/rest/${restApi.id}/settings`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Edit API settings' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Edit API settings' })).toBeInTheDocument();
  });
});
