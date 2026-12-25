import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createEventSourceMapping,
  createFunctionDetail,
  functionApiUrl,
  functionPageRoutes,
  queueArn,
} from '../lambda-test-data';

const FUNCTION_NAME = 'orders-api';
const BASE_PATH = `/lambda/functions/${FUNCTION_NAME}`;
const CONFIGURATION_URL = functionApiUrl(FUNCTION_NAME, '/configuration');
const MAPPINGS_URL = functionApiUrl(FUNCTION_NAME, '/event-source-mappings');
const detail = createFunctionDetail(FUNCTION_NAME, { environment: { STAGE: 'dev' } });

describe('EditBasicSettingsPage', () => {
  it('should send only the changed settings', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [`PATCH ${CONFIGURATION_URL}`]: { body: { function: { ...detail, memorySize: 512 } } },
    });
    renderApp(`${BASE_PATH}/edit/basic-settings`);
    const memory = await screen.findByRole('spinbutton', { name: 'Memory' });

    // Act
    await user.clear(memory);
    await user.type(memory, '512');
    await user.clear(screen.getByRole('spinbutton', { name: 'Timeout seconds' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Timeout seconds' }), '30');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the function ${FUNCTION_NAME}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', CONFIGURATION_URL)).toEqual([
      { memorySize: 512, timeout: 30 },
    ]);
  });

  it('should focus the minutes from the label and give the seconds their own ID', async () => {
    // Arrange
    mockApi(functionPageRoutes(detail));

    // Act
    renderApp(`${BASE_PATH}/edit/basic-settings`);

    // Assert
    const minutes = await screen.findByRole('spinbutton', { name: 'Timeout minutes' });
    const seconds = screen.getByRole('spinbutton', { name: 'Timeout seconds' });
    expect(screen.getByText('Timeout')).toHaveAttribute('for', minutes.id);
    expect(seconds.id).not.toBe(minutes.id);
  });

  it('should start from the settings of now and not from those of the page before', async () => {
    // Arrange
    const user = userEvent.setup();
    let memorySize = 128;
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [functionApiUrl(FUNCTION_NAME)]: () => ({ body: { function: { ...detail, memorySize } } }),
      [`PATCH ${CONFIGURATION_URL}`]: { body: { function: detail } },
    });
    renderApp(`${BASE_PATH}?tab=configure&subtab=general`);
    const editButton = await screen.findByRole('button', { name: 'Edit' });
    memorySize = 512;

    // Act
    await user.click(editButton);
    const memory = await screen.findByRole('spinbutton', { name: 'Memory' });
    expect(memory).toHaveValue(512);
    await user.type(screen.getByRole('textbox', { name: 'Description' }), 'Orders');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`Successfully updated the function ${FUNCTION_NAME}.`);
    expect(getRequestBodies(fetchMock, 'PATCH', CONFIGURATION_URL)).toEqual([
      { description: 'Orders' },
    ]);
  });

  it('should close without a request when nothing was changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(functionPageRoutes(detail));
    renderApp(`${BASE_PATH}/edit/basic-settings`);
    await screen.findByRole('spinbutton', { name: 'Memory' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: FUNCTION_NAME })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', CONFIGURATION_URL)).toEqual([]);
  });

  it('should refuse memory below 128 MB', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(functionPageRoutes(detail));
    renderApp(`${BASE_PATH}/edit/basic-settings`);
    const memory = await screen.findByRole('spinbutton', { name: 'Memory' });

    // Act
    await user.clear(memory);
    await user.type(memory, '64');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(screen.getAllByText('Set memory to between 128 MB and 10 GB').length).toBeGreaterThan(0);
    expect(getRequestBodies(fetchMock, 'PATCH', CONFIGURATION_URL)).toEqual([]);
  });

  it('should show the not-found state for a missing function', async () => {
    // Arrange
    mockApi({
      [functionApiUrl('missing')]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Function not found'),
      },
    });

    // Act
    renderApp('/lambda/functions/missing/edit/basic-settings');

    // Assert
    expect(await screen.findByText('Function not found')).toBeInTheDocument();
  });
});

describe('EditEnvironmentVariablesPage', () => {
  it('should send only the added, changed and removed variables', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...functionPageRoutes({ ...detail, environment: { STAGE: 'dev', OLD: '1', KEPT: '2' } }),
      [`PATCH ${CONFIGURATION_URL}`]: { body: { function: detail } },
    });
    renderApp(`${BASE_PATH}/edit/environment-variables`);
    const stage = await screen.findByRole('textbox', { name: 'Value 1' });

    // Act
    await user.clear(stage);
    await user.type(stage, 'prod');
    await user.click(screen.getAllByRole('button', { name: 'Remove' })[1] as HTMLElement);
    await user.click(screen.getByRole('button', { name: 'Add environment variable' }));
    await user.type(screen.getByRole('textbox', { name: 'Key 3' }), 'GREETING');
    await user.type(screen.getByRole('textbox', { name: 'Value 3' }), 'hello');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`Successfully updated the function ${FUNCTION_NAME}.`);
    expect(getRequestBodies(fetchMock, 'PATCH', CONFIGURATION_URL)).toEqual([
      {
        environmentChanges: { changed: { STAGE: 'prod', GREETING: 'hello' }, removedKeys: ['OLD'] },
      },
    ]);
  });

  it('should refuse a key that starts with a digit', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(functionPageRoutes(detail));
    renderApp(`${BASE_PATH}/edit/environment-variables`);
    const key = await screen.findByRole('textbox', { name: 'Key 1' });

    // Act
    await user.clear(key);
    await user.type(key, '1STAGE');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(/must start with a letter/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', CONFIGURATION_URL)).toEqual([]);
  });
});

describe('AddTriggerPage', () => {
  async function fillSqsTrigger(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: /^Trigger source/ }));
    await user.click(screen.getByRole('option', { name: /SQS/ }));
    await user.type(screen.getByRole('combobox', { name: 'SQS queue' }), queueArn('orders'));
  }

  it('should create a deactivated SQS trigger with the poller settings', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [`POST ${MAPPINGS_URL}`]: {
        status: 201,
        body: { eventSourceMapping: createEventSourceMapping('orders') },
      },
    });
    renderApp(`${BASE_PATH}/add/trigger`);
    await fillSqsTrigger(user);

    // Act
    await user.clear(screen.getByRole('spinbutton', { name: 'Batch size' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Batch size' }), '5');
    await user.click(screen.getByRole('checkbox', { name: /Report batch item failures/ }));
    const addButtons = screen.getAllByRole('button', { name: 'Add' });
    await user.click(addButtons[addButtons.length - 1] as HTMLElement);

    // Assert
    expect(
      await screen.findByText(
        `The trigger orders was successfully added to function ${FUNCTION_NAME}. The trigger is in a disabled state.`,
      ),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', MAPPINGS_URL)).toEqual([
      {
        eventSourceArn: queueArn('orders'),
        enabled: false,
        batchSize: 5,
        maximumBatchingWindowInSeconds: 0,
        reportBatchItemFailures: true,
      },
    ]);
  });

  it('should show the emulator message when the role cannot read the queue', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...functionPageRoutes(detail),
      [`POST ${MAPPINGS_URL}`]: {
        status: 400,
        body: errorBody(
          'InvalidParameterValueException',
          'The function execution role does not have permissions to call ReceiveMessage on SQS',
        ),
      },
    });
    renderApp(`${BASE_PATH}/add/trigger`);
    await fillSqsTrigger(user);

    // Act
    const addButtons = screen.getAllByRole('button', { name: 'Add' });
    await user.click(addButtons[addButtons.length - 1] as HTMLElement);

    // Assert
    expect(
      await screen.findByText(/does not have permissions to call ReceiveMessage/),
    ).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name: 'Add trigger' })).toBeInTheDocument();
  });
});

describe('EditFunctionUrlPage', () => {
  it('should create a function URL with auth type NONE', async () => {
    // Arrange
    const user = userEvent.setup();
    const urlApi = functionApiUrl(FUNCTION_NAME, '/url');
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [urlApi]: { body: { functionUrl: null } },
      [`PUT ${urlApi}`]: {
        body: {
          functionUrl: {
            functionUrl: 'https://127.0.0.1:9297/_aws/lambda-url/abc/',
            authType: 'NONE',
            invokeMode: 'BUFFERED',
            creationTime: null,
            lastModifiedTime: null,
            cors: null,
          },
        },
      },
    });
    renderApp(`${BASE_PATH}/edit/function-url`);

    // Act
    await user.click(await screen.findByRole('radio', { name: /^NONE/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Function URL created for function ${FUNCTION_NAME}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', urlApi)).toEqual([
      { authType: 'NONE', invokeMode: 'BUFFERED', cors: null },
    ]);
  });

  it('should save the CORS settings once they are valid', async () => {
    // Arrange
    const user = userEvent.setup();
    const urlApi = functionApiUrl(FUNCTION_NAME, '/url');
    const urlConfig = {
      functionUrl: 'https://127.0.0.1:9297/_aws/lambda-url/abc/',
      authType: 'AWS_IAM',
      invokeMode: 'BUFFERED',
      creationTime: null,
      lastModifiedTime: null,
      cors: null,
    };
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [urlApi]: { body: { functionUrl: urlConfig } },
      [`PATCH ${urlApi}`]: { body: { functionUrl: urlConfig } },
    });
    renderApp(`${BASE_PATH}/edit/function-url`);
    await user.click(await screen.findByRole('button', { name: 'Additional settings' }));
    await user.click(
      screen.getByRole('checkbox', { name: /Configure cross-origin resource sharing/ }),
    );

    // Act
    const origins = screen.getByRole('textbox', { name: 'Allow origin' });
    await user.clear(origins);
    await user.type(origins, 'https://a.example, https://b.example');
    await user.type(screen.getByRole('textbox', { name: 'Allow headers' }), 'x-custom');
    await user.type(screen.getByRole('spinbutton', { name: 'Max age' }), '90000');
    await user.click(screen.getByRole('checkbox', { name: /Allow credentials/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Enter a whole number of seconds from 0 to 86400.')).toBeVisible();
    await user.clear(screen.getByRole('spinbutton', { name: 'Max age' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Max age' }), '600');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Function URL updated for function ${FUNCTION_NAME}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', urlApi)).toEqual([
      {
        cors: {
          allowOrigins: ['https://a.example', 'https://b.example'],
          allowMethods: ['*'],
          allowHeaders: ['x-custom'],
          exposeHeaders: [],
          maxAge: 600,
          allowCredentials: true,
        },
        loaded: { cors: null },
      },
    ]);
  });

  const URL_API = functionApiUrl(FUNCTION_NAME, '/url');
  const URL_CONFIG = {
    functionUrl: 'https://127.0.0.1:9297/_aws/lambda-url/abc/',
    authType: 'AWS_IAM',
    invokeMode: 'BUFFERED',
    creationTime: null,
    lastModifiedTime: null,
    cors: {
      allowOrigins: ['https://a.example'],
      allowMethods: ['*'],
      allowHeaders: [],
      exposeHeaders: [],
      maxAge: 300,
      allowCredentials: false,
    },
  };

  it('should send only the changed setting, also inside CORS', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      [URL_API]: { body: { functionUrl: URL_CONFIG } },
      [`PATCH ${URL_API}`]: { body: { functionUrl: URL_CONFIG } },
    });
    renderApp(`${BASE_PATH}/edit/function-url`);
    await user.click(await screen.findByRole('button', { name: 'Additional settings' }));

    // Act
    await user.click(screen.getByRole('checkbox', { name: /Allow credentials/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`Function URL updated for function ${FUNCTION_NAME}.`);
    expect(getRequestBodies(fetchMock, 'PATCH', URL_API)).toEqual([
      { cors: { allowCredentials: true }, loaded: { cors: URL_CONFIG.cors } },
    ]);
  });

  it('should name every CORS value that was set elsewhere before it is replaced', async () => {
    // Arrange
    const user = userEvent.setup();
    const elsewhere = {
      allowOrigins: ['https://out.example'],
      allowMethods: ['GET', 'PUT'],
      allowHeaders: ['x-out'],
      exposeHeaders: ['x-shown'],
      maxAge: 60,
      allowCredentials: true,
    };
    mockApi({
      ...functionPageRoutes(detail),
      ...changedElsewhere({
        read: URL_API,
        save: `PATCH ${URL_API}`,
        before: { functionUrl: { ...URL_CONFIG, cors: null } },
        after: { functionUrl: { ...URL_CONFIG, cors: elsewhere } },
      }),
    });
    renderApp(`${BASE_PATH}/edit/function-url`);
    await user.click(await screen.findByRole('button', { name: 'Additional settings' }));
    await user.click(
      screen.getByRole('checkbox', { name: /Configure cross-origin resource sharing/ }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    const text =
      'CORS is on now (Allow origin: https://out.example; Expose headers: x-shown; Allow headers: x-out; Allow methods: GET, PUT; Max age: 60 seconds; Allow credentials: yes).';
    expect(await screen.findByText((content) => content.includes(text))).toBeVisible();
  });

  it('should name an origin that was added elsewhere before a chosen * replaces it', async () => {
    // Arrange
    const user = userEvent.setup();
    const added = {
      ...URL_CONFIG.cors,
      allowOrigins: ['https://a.example', 'https://out.example'],
    };
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      ...changedElsewhere({
        read: URL_API,
        save: `PATCH ${URL_API}`,
        before: { functionUrl: URL_CONFIG },
        after: { functionUrl: { ...URL_CONFIG, cors: added } },
        saved: { body: { functionUrl: URL_CONFIG } },
      }),
    });
    renderApp(`${BASE_PATH}/edit/function-url`);
    await user.click(await screen.findByRole('button', { name: 'Additional settings' }));
    const origins = screen.getByRole('textbox', { name: 'Allow origin' });
    await user.clear(origins);
    await user.type(origins, '*');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(
        /Allow origin also has https:\/\/out\.example now\. Saving again stores/,
      ),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`Function URL updated for function ${FUNCTION_NAME}.`);
    expect(getRequestBodies(fetchMock, 'PATCH', URL_API)).toEqual([
      { cors: { allowOrigins: ['*'] }, loaded: { cors: URL_CONFIG.cors } },
      { cors: { allowOrigins: ['*'] }, loaded: { cors: added } },
    ]);
  });

  it('should save the whole CORS settings again after CORS was turned off elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...functionPageRoutes(detail),
      ...changedElsewhere({
        read: URL_API,
        save: `PATCH ${URL_API}`,
        before: { functionUrl: URL_CONFIG },
        after: { functionUrl: { ...URL_CONFIG, cors: null } },
        saved: { body: { functionUrl: URL_CONFIG } },
      }),
    });
    renderApp(`${BASE_PATH}/edit/function-url`);
    await user.click(await screen.findByRole('button', { name: 'Additional settings' }));
    await user.click(screen.getByRole('checkbox', { name: /Allow credentials/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/CORS is off now/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`Function URL updated for function ${FUNCTION_NAME}.`);
    expect(getRequestBodies(fetchMock, 'PATCH', URL_API)).toEqual([
      { cors: { allowCredentials: true }, loaded: { cors: URL_CONFIG.cors } },
      { cors: { ...URL_CONFIG.cors, allowCredentials: true }, loaded: { cors: null } },
    ]);
  });

  it('should not offer to create a URL when the read of the URL fails', async () => {
    mockApi({
      ...functionPageRoutes(detail),
      [URL_API]: { status: 500, body: errorBody('ServiceException', 'The read failed.') },
    });

    renderApp(`${BASE_PATH}/edit/function-url`);

    expect(await screen.findByText(/The read failed\./)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });
});
