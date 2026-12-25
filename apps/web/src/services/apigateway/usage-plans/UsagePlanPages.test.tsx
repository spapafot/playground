import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createApiSummary, createRestStage } from '../apigateway-test-data';
import type { UsagePlan, UsagePlanKey } from './usage-plans-types';

const PLANS_API = '/api/apigateway/usage-plans';
const shopApi = createApiSummary('shop', 'REST', { id: 'shop01' });
const chatApi = createApiSummary('chat', 'WEBSOCKET', { id: 'chat01' });

const goldPlan: UsagePlan = {
  id: 'p1gold',
  name: 'Gold',
  description: 'Partners',
  throttle: { rateLimit: 5, burstLimit: 10 },
  quota: { limit: 100, period: 'DAY' },
  apiStages: [
    { apiId: 'shop01', apiName: 'shop', apiProtocol: 'REST', stage: 'prod' },
    { apiId: 'chat01', apiName: 'chat', apiProtocol: 'WEBSOCKET', stage: 'production' },
  ],
  tags: {},
};
const planKey: UsagePlanKey = {
  id: 'k1mobile',
  name: 'mobile',
  type: 'API_KEY',
  usedToday: 2,
  remaining: 98,
};

function mockPlansApi(overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [PLANS_API]: { body: { usagePlans: [goldPlan] } },
    [`POST ${PLANS_API}`]: { status: 201, body: { usagePlan: goldPlan } },
    [`${PLANS_API}/p1gold`]: { body: { usagePlan: goldPlan } },
    [`PUT ${PLANS_API}/p1gold`]: { body: { usagePlan: { ...goldPlan, quota: null } } },
    [`DELETE ${PLANS_API}/p1gold`]: { status: 204 },
    [`${PLANS_API}/p1gold/keys`]: { body: { keys: [planKey] } },
    [`DELETE ${PLANS_API}/p1gold/api-stages?apiId=shop01&stage=prod`]: {
      body: { usagePlan: { ...goldPlan, apiStages: [] } },
    },
    '/api/apigateway/apis': {
      body: { apis: [shopApi, chatApi, createApiSummary('orders', 'HTTP')] },
    },
    '/api/apigateway/websocket-apis/chat01/stages': { body: { stages: [{ name: 'production' }] } },
    '/api/apigateway/rest-apis/shop01/stages': {
      body: { stages: [createRestStage({ name: 'prod' }), createRestStage({ name: 'dev' })] },
    },
    ...overrides,
  });
}

describe('Usage plans page', () => {
  it('should list the plans with their limits', async () => {
    // Arrange
    mockPlansApi();

    // Act
    renderApp('/apigateway/usage-plans');

    // Assert
    expect(await screen.findByRole('link', { name: 'Gold' })).toBeInTheDocument();
    expect(screen.getByText('5 requests per second, burst 10')).toBeInTheDocument();
    expect(screen.getByText('100 requests per day')).toBeInTheDocument();
  });

  it('should delete a plan and keep the success message', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPlansApi();
    renderApp('/apigateway/usage-plans');
    await user.click(await screen.findByRole('radio', { name: /Gold/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete usage plan' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Usage plan Gold was deleted.')).toBeInTheDocument();
  });
});

describe('Create usage plan page', () => {
  it('should check the limits before sending anything', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPlansApi();
    renderApp('/apigateway/usage-plans/create');
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'Gold');

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Enable throttling' }));
    await user.type(screen.getByRole('textbox', { name: /Rate/ }), '0');
    await user.type(screen.getByRole('textbox', { name: /Burst/ }), '1.5');
    await user.click(screen.getByRole('button', { name: 'Create usage plan' }));

    // Assert
    expect(
      await screen.findByText('Enter a rate above 0 and up to 10000 requests per second.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Enter a whole number from 1 to 5000.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', PLANS_API)).toEqual([]);
  });

  it('should create a plan with a quota and an API stage', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPlansApi();
    renderApp('/apigateway/usage-plans/create');
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'Gold');
    await user.click(screen.getByRole('checkbox', { name: 'Enable quota' }));
    await user.type(screen.getByRole('textbox', { name: 'Requests' }), '100');
    await user.click(screen.getByRole('button', { name: /Period/ }));
    await user.click(await screen.findByRole('option', { name: 'Requests per day' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Add API stage' }));
    await user.click(screen.getByRole('button', { name: /^API/ }));
    await user.click(await screen.findByRole('option', { name: /shop/ }));
    await user.click(screen.getByRole('button', { name: /^Stage/ }));
    await user.click(await screen.findByRole('option', { name: 'prod' }));
    await user.click(screen.getByRole('button', { name: 'Create usage plan' }));

    // Assert
    expect(await screen.findByText('Successfully created usage plan Gold.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', PLANS_API)).toEqual([
      {
        name: 'Gold',
        description: '',
        throttle: null,
        quota: { limit: 100, period: 'DAY' },
        apiStages: [{ apiId: 'shop01', stage: 'prod' }],
        tags: {},
      },
    ]);
  });
});

describe('Create usage plan page with a WebSocket API', () => {
  it('should offer REST and WebSocket APIs and the stages of the chosen one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPlansApi();
    renderApp('/apigateway/usage-plans/create');
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'Chat');
    await user.click(screen.getByRole('button', { name: 'Add API stage' }));
    await user.click(screen.getByRole('button', { name: /^API/ }));
    expect(await screen.findByRole('option', { name: /shop/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /orders/ })).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('option', { name: /chat/ }));
    await user.click(screen.getByRole('button', { name: /^Stage/ }));
    await user.click(await screen.findByRole('option', { name: 'production' }));
    await user.click(screen.getByRole('button', { name: 'Create usage plan' }));

    // Assert
    expect(await screen.findByText('Successfully created usage plan Chat.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', PLANS_API)).toEqual([
      expect.objectContaining({ apiStages: [{ apiId: 'chat01', stage: 'production' }] }),
    ]);
  });
});

describe('Usage plan details page', () => {
  it('should not ask for the usage plan again after deleting it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPlansApi({ [`DELETE ${PLANS_API}/p1gold`]: { status: 204 } });
    renderApp('/apigateway/usage-plans/p1gold');
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'delete');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(/was deleted\./)).toBeInTheDocument();
    await screen.findByRole('heading', { name: /Usage plans/ });
    const calls = fetchMock.mock.calls.map(
      ([url, init]) => `${init?.method ?? 'GET'} ${String(url)}`,
    );
    const deleteIndex = calls.indexOf(`DELETE ${PLANS_API}/p1gold`);
    expect(deleteIndex).toBeGreaterThan(-1);
    expect(calls.slice(deleteIndex + 1).filter((call) => call.includes('/p1gold'))).toEqual([]);
  });

  it("should show the plan's stages and its keys with today's usage", async () => {
    // Arrange
    const user = userEvent.setup();
    mockPlansApi();
    renderApp('/apigateway/usage-plans/p1gold');
    expect(await screen.findByRole('heading', { level: 1, name: 'Gold' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'shop' })).toHaveAttribute(
      'href',
      '/apigateway/apis/rest/shop01/stages',
    );
    expect(screen.getByRole('link', { name: 'chat' })).toHaveAttribute(
      'href',
      '/apigateway/apis/websocket/chat01/stages',
    );

    // Act
    await user.click(screen.getByRole('tab', { name: 'API keys' }));

    // Assert
    expect(await screen.findByRole('link', { name: 'mobile' })).toBeInTheDocument();
    expect(screen.getByText('98')).toBeInTheDocument();
  });

  it('should remove an API stage from the plan', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPlansApi();
    renderApp('/apigateway/usage-plans/p1gold');
    await user.click(await screen.findByRole('radio', { name: /shop/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove API stage' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Remove' }));

    // Assert
    expect(
      await screen.findByText('Successfully removed shop (prod) from usage plan Gold.'),
    ).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) =>
          String(url).endsWith('/api-stages?apiId=shop01&stage=prod') &&
          (init as RequestInit | undefined)?.method === 'DELETE',
      ),
    ).toBe(true);
  });

  it('should turn off the quota on the edit page', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPlansApi();
    renderApp('/apigateway/usage-plans/p1gold/edit');

    // Act
    await user.click(await screen.findByRole('checkbox', { name: 'Enable quota' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated usage plan Gold.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${PLANS_API}/p1gold`)).toEqual([{ quota: null }]);
  });

  it('should open with the stored plan and send only the limit that changed', async () => {
    // Arrange
    const user = userEvent.setup();
    let stored = goldPlan;
    const fetchMock = mockPlansApi({
      [`${PLANS_API}/p1gold`]: () => ({ body: { usagePlan: stored } }),
    });
    renderApp('/apigateway/usage-plans/p1gold');
    const edit = await screen.findByRole('button', { name: 'Edit' });
    stored = { ...goldPlan, throttle: { rateLimit: 2, burstLimit: 4 }, quota: null };

    // Act
    await user.click(edit);
    const burst = await screen.findByRole('textbox', { name: 'Burst' });
    expect(burst).toHaveValue('4');
    expect(screen.getByRole('checkbox', { name: 'Enable quota' })).not.toBeChecked();
    await user.type(burst, '0');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated usage plan Gold.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${PLANS_API}/p1gold`)).toEqual([
      { throttle: { burstLimit: 40 }, loaded: { throttle: true } },
    ]);
  });

  it('should say what was turned off elsewhere, then save the typed limits with the other ones', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPlansApi({
      ...changedElsewhere({
        read: `${PLANS_API}/p1gold`,
        save: `PUT ${PLANS_API}/p1gold`,
        before: { usagePlan: goldPlan },
        after: { usagePlan: { ...goldPlan, throttle: null, quota: null } },
        saved: { body: { usagePlan: goldPlan } },
      }),
    });
    renderApp('/apigateway/usage-plans/p1gold/edit');
    const burst = await screen.findByRole('textbox', { name: 'Burst' });

    // Act
    await user.type(burst, '0');
    await user.type(screen.getByRole('textbox', { name: 'Requests' }), '0');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText(/Throttling is off now\. The quota is off now\./),
    ).toBeInTheDocument();
    expect(burst).toHaveValue('100');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated usage plan Gold.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${PLANS_API}/p1gold`)).toEqual([
      {
        throttle: { burstLimit: 100 },
        quota: { limit: 1000 },
        loaded: { throttle: true, quota: true },
      },
      {
        throttle: { rateLimit: 5, burstLimit: 100 },
        quota: { limit: 1000, period: 'DAY' },
        loaded: { throttle: false, quota: false },
      },
    ]);
  });

  it('should send nothing when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPlansApi();
    renderApp('/apigateway/usage-plans/p1gold/edit');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${PLANS_API}/p1gold`)).toEqual([]);
  });
});
