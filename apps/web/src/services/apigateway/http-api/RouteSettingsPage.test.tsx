import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { createHttpApiDetail, createHttpStage } from '../apigateway-test-data';

const api = createHttpApiDetail();
const API_PATH = `/api/apigateway/http-apis/${api.id}`;
const STAGES_API_PATH = `${API_PATH}/stages`;
const THROTTLING_PATH = `/apigateway/apis/http/${api.id}/throttling`;
const METRICS_PATH = `/apigateway/apis/http/${api.id}/metrics`;
const DEFAULT_STAGE_API_PATH = `${STAGES_API_PATH}/${encodeURIComponent('$default')}`;
const ORDERS_ROUTE = 'GET /orders';
const defaultStage = createHttpStage({
  routeSettings: [
    {
      routeKey: ORDERS_ROUTE,
      throttlingBurstLimit: 3000,
      throttlingRateLimit: 1500,
      detailedMetricsEnabled: true,
    },
  ],
});
const devStage = createHttpStage({
  name: 'dev',
  defaultRouteSettings: {
    throttlingBurstLimit: 200,
    throttlingRateLimit: 100,
    detailedMetricsEnabled: false,
  },
});

function mockSettingsApi(overrides: Parameters<typeof mockApi>[0] = {}) {
  let isDeleted = false;
  return mockApi({
    [API_PATH]: { body: { api } },
    [STAGES_API_PATH]: () => ({
      body: {
        stages: [isDeleted ? { ...defaultStage, routeSettings: [] } : defaultStage, devStage],
      },
    }),
    '/api/apigateway/account': {
      body: { account: { throttling: { burstLimit: 5000, rateLimit: 10000 } } },
    },
    [`PUT ${DEFAULT_STAGE_API_PATH}/default-route-settings`]: { body: { stage: defaultStage } },
    [`PUT ${DEFAULT_STAGE_API_PATH}/route-settings`]: { body: { stage: defaultStage } },
    [`DELETE ${DEFAULT_STAGE_API_PATH}/route-settings/${encodeURIComponent(ORDERS_ROUTE)}`]: () => {
      isDeleted = true;
      return { status: 204 };
    },
    ...overrides,
  });
}

describe('HttpThrottlingPage', () => {
  it('should show the $default stage with its default and account throttling', async () => {
    // Arrange
    mockSettingsApi();

    // Act
    renderApp(THROTTLING_PATH);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: /Throttling for \$default stage/ }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Stage: $default' })).toBeInTheDocument();
    expect(screen.getAllByText('Not configured')).toHaveLength(2);
    expect(await screen.findByText('5000')).toBeInTheDocument();
    expect(screen.getByText('10000')).toBeInTheDocument();
    expect(screen.getByText('Please select a route to edit')).toBeInTheDocument();
  });

  it('should save the default route throttling of the stage', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(THROTTLING_PATH);
    await screen.findByRole('heading', { level: 2, name: 'Default route throttling' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Edit default route throttling' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('checkbox', { name: /Enable throttling/ }));
    await user.type(dialog.getByRole('spinbutton', { name: 'Burst limit' }), '2000');
    await user.type(dialog.getByRole('spinbutton', { name: 'Rate limit' }), '1000.5');
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(
        'Successfully updated the default route throttling of stage $default.',
      ),
    ).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', `${DEFAULT_STAGE_API_PATH}/default-route-settings`),
    ).toEqual([
      { throttling: { burstLimit: 2000, rateLimit: 1000.5 }, loaded: { throttling: false } },
    ]);
  });

  it('should send only the limit of a route that was changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(`${THROTTLING_PATH}?route=${encodeURIComponent(ORDERS_ROUTE)}`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Edit selected route throttling' }));
    const dialog = within(await screen.findByRole('dialog'));
    const rate = dialog.getByRole('spinbutton', { name: 'Rate limit' });
    await user.clear(rate);
    await user.type(rate, '900');
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the throttling of route ${ORDERS_ROUTE}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${DEFAULT_STAGE_API_PATH}/route-settings`)).toEqual([
      { routeKey: ORDERS_ROUTE, throttling: { rateLimit: 900 }, loaded: { throttling: true } },
    ]);
  });

  it('should turn the throttling of a route off in one step', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(`${THROTTLING_PATH}?route=${encodeURIComponent(ORDERS_ROUTE)}`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Edit selected route throttling' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('checkbox', { name: /Enable throttling/ }));
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the throttling of route ${ORDERS_ROUTE}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${DEFAULT_STAGE_API_PATH}/route-settings`)).toEqual([
      { routeKey: ORDERS_ROUTE, throttling: null },
    ]);
  });

  it('should send nothing and close without a change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(`${THROTTLING_PATH}?route=${encodeURIComponent(ORDERS_ROUTE)}`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Edit selected route throttling' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(
      getRequestBodies(fetchMock, 'PUT', `${DEFAULT_STAGE_API_PATH}/route-settings`),
    ).toHaveLength(0);
  });

  it('should keep the typed limit when the route lost its settings, and save both limits then', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi({
      ...changedElsewhere({
        read: STAGES_API_PATH,
        save: `PUT ${DEFAULT_STAGE_API_PATH}/route-settings`,
        before: { stages: [defaultStage] },
        after: { stages: [{ ...defaultStage, routeSettings: [] }] },
        saved: { body: { stage: defaultStage } },
      }),
    });
    renderApp(`${THROTTLING_PATH}?route=${encodeURIComponent(ORDERS_ROUTE)}`);
    await user.click(await screen.findByRole('button', { name: 'Edit selected route throttling' }));
    const dialog = within(await screen.findByRole('dialog'));
    const burst = dialog.getByRole('spinbutton', { name: 'Burst limit' });

    // Act
    await user.clear(burst);
    await user.type(burst, '50');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(
      await dialog.findByText(
        `The throttling of route ${ORDERS_ROUTE} changed since you opened this page`,
      ),
    ).toBeInTheDocument();
    expect(burst).toHaveValue(50);
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the throttling of route ${ORDERS_ROUTE}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${DEFAULT_STAGE_API_PATH}/route-settings`)).toEqual([
      { routeKey: ORDERS_ROUTE, throttling: { burstLimit: 50 }, loaded: { throttling: true } },
      {
        routeKey: ORDERS_ROUTE,
        throttling: { burstLimit: 50, rateLimit: 1500 },
        loaded: { throttling: false },
      },
    ]);
  });

  it('should say that throttling was turned on elsewhere, then replace its limits', async () => {
    // Arrange
    const user = userEvent.setup();
    const throttledStage = {
      ...defaultStage,
      defaultRouteSettings: {
        ...defaultStage.defaultRouteSettings,
        throttlingBurstLimit: 7,
        throttlingRateLimit: 3,
      },
    };
    const fetchMock = mockSettingsApi({
      ...changedElsewhere({
        read: STAGES_API_PATH,
        save: `PUT ${DEFAULT_STAGE_API_PATH}/default-route-settings`,
        before: { stages: [defaultStage] },
        after: { stages: [throttledStage] },
        saved: { body: { stage: defaultStage } },
      }),
    });
    renderApp(THROTTLING_PATH);
    await user.click(await screen.findByRole('button', { name: 'Edit default route throttling' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('checkbox', { name: /Enable throttling/ }));
    await user.type(dialog.getByRole('spinbutton', { name: 'Burst limit' }), '7');
    await user.type(dialog.getByRole('spinbutton', { name: 'Rate limit' }), '50');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(
      await dialog.findByText(/It is on now, with a burst limit of 7 and a rate limit of 3\./),
    ).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText('Successfully updated the default route throttling of stage $default.');
    expect(
      getRequestBodies(fetchMock, 'PUT', `${DEFAULT_STAGE_API_PATH}/default-route-settings`),
    ).toEqual([
      { throttling: { burstLimit: 7, rateLimit: 50 }, loaded: { throttling: false } },
      { throttling: { rateLimit: 50 }, loaded: { throttling: true } },
    ]);
  });

  it('should show in the dialog why API Gateway refused one limit alone', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'Both throttling limits are required';
    mockSettingsApi({
      [`PUT ${DEFAULT_STAGE_API_PATH}/route-settings`]: {
        status: 400,
        body: errorBody('BadRequestException', message),
      },
    });
    renderApp(`${THROTTLING_PATH}?route=${encodeURIComponent(ORDERS_ROUTE)}`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Edit selected route throttling' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('spinbutton', { name: 'Rate limit' }), '0');
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    await expectErrorInDialog('Edit selected route throttling', {
      header: `Failed to update the throttling of route ${ORDERS_ROUTE}`,
      message,
    });
  });

  it('should refuse a burst limit that is not a whole number', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(THROTTLING_PATH);
    await screen.findByRole('heading', { level: 2, name: 'Default route throttling' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Edit default route throttling' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('checkbox', { name: /Enable throttling/ }));
    await user.type(dialog.getByRole('spinbutton', { name: 'Burst limit' }), '1.5');
    await user.type(dialog.getByRole('spinbutton', { name: 'Rate limit' }), '10');
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await dialog.findByText(/Enter a whole number of requests/)).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'PUT', `${DEFAULT_STAGE_API_PATH}/default-route-settings`),
    ).toHaveLength(0);
  });

  it('should show the settings of a route chosen in the tree and delete them', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(THROTTLING_PATH);

    // Act
    const tree = within(await screen.findByRole('tree', { name: 'Routes for orders-api' }));
    await user.click(tree.getByRole('button', { name: ORDERS_ROUTE }));
    expect(await screen.findByText('3000')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete route settings' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Successfully deleted the settings of ${ORDERS_ROUTE}.`),
    ).toBeVisible();
    expect(
      getRequestBodies(
        fetchMock,
        'DELETE',
        `${DEFAULT_STAGE_API_PATH}/route-settings/${encodeURIComponent(ORDERS_ROUTE)}`,
      ),
    ).toHaveLength(1);
  });

  it('should show another stage chosen with the stage control', async () => {
    // Arrange
    const user = userEvent.setup();
    mockSettingsApi();
    renderApp(THROTTLING_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Stage: $default' }));
    await user.click(await screen.findByRole('menuitem', { name: 'dev' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: /Throttling for dev stage/ }),
    ).toBeVisible();
    expect(screen.getByText('200')).toBeInTheDocument();
  });
});

describe('HttpMetricsPage', () => {
  it('should turn on detailed metrics by default for the stage', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(METRICS_PATH);
    expect(
      await screen.findByRole('heading', { level: 1, name: /Metrics for \$default stage/ }),
    ).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: 'Edit default route metrics' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('checkbox', { name: /Enable detailed route metrics/ }));
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated the default route metrics of stage $default.'),
    ).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', `${DEFAULT_STAGE_API_PATH}/default-route-settings`),
    ).toEqual([{ detailedMetricsEnabled: true }]);
    expect(screen.queryByRole('heading', { name: 'Account throttling' })).not.toBeInTheDocument();
  });

  it('should change the metrics of a route that has its own settings', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(`${METRICS_PATH}?route=${encodeURIComponent(ORDERS_ROUTE)}`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Edit selected route metrics' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('checkbox', { name: /Enable detailed route metrics/ }));
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the metrics of route ${ORDERS_ROUTE}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${DEFAULT_STAGE_API_PATH}/route-settings`)).toEqual([
      { routeKey: ORDERS_ROUTE, detailedMetricsEnabled: false },
    ]);
  });
});
