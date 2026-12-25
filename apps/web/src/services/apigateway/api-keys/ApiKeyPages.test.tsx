import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import type { UsagePlan } from '../usage-plans/usage-plans-types';
import type { ApiKey, ApiKeyDetail } from './api-keys-types';

const KEYS_API = '/api/apigateway/api-keys';
const KEY_VALUE = 'abcdefghijklmnopqrstuvwxyz0123456789ABCD';

const mobileKey: ApiKeyDetail = {
  id: 'k1mobile',
  name: 'mobile',
  description: 'Mobile app',
  enabled: true,
  createdDate: '2026-12-19T08:00:00.000Z',
  lastUpdatedDate: '2026-12-19T08:00:00.000Z',
  tags: { team: 'web' },
  value: KEY_VALUE,
};
const partnerKey: ApiKey = {
  ...mobileKey,
  id: 'k2partner',
  name: 'partner',
  description: null,
  enabled: false,
  tags: {},
};
const goldPlan: UsagePlan = {
  id: 'p1gold',
  name: 'Gold',
  description: null,
  throttle: { rateLimit: 5, burstLimit: 10 },
  quota: { limit: 100, period: 'DAY' },
  apiStages: [],
  tags: {},
};
const silverPlan: UsagePlan = { ...goldPlan, id: 'p2silver', name: 'Silver', quota: null };

function mockKeysApi(overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [KEYS_API]: { body: { apiKeys: [mobileKey, partnerKey] } },
    [`POST ${KEYS_API}`]: { status: 201, body: { apiKey: mobileKey } },
    [`POST ${KEYS_API}/import`]: { status: 201, body: { ids: ['k3'], warnings: [] } },
    [`${KEYS_API}/k1mobile`]: { body: { apiKey: mobileKey } },
    [`PUT ${KEYS_API}/k1mobile`]: { body: { apiKey: { ...mobileKey, enabled: false } } },
    [`DELETE ${KEYS_API}/k2partner`]: { status: 204 },
    [`${KEYS_API}/k1mobile/usage-plans`]: { body: { usagePlans: [goldPlan] } },
    '/api/apigateway/usage-plans': { body: { usagePlans: [goldPlan, silverPlan] } },
    'POST /api/apigateway/usage-plans/p2silver/keys': { status: 204 },
    [`${KEYS_API}/missing`]: {
      status: 404,
      body: { error: { code: 'NOT_FOUND', message: 'Invalid API Key identifier specified' } },
    },
    ...overrides,
  });
}

describe('API keys page', () => {
  it('should list the keys with their status', async () => {
    // Arrange
    mockKeysApi();

    // Act
    renderApp('/apigateway/api-keys');

    // Assert
    expect(await screen.findByRole('link', { name: 'mobile' })).toBeInTheDocument();
    expect(screen.getByText('Enabled')).toBeInTheDocument();
    expect(screen.getByText('Disabled')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Find API keys')).toBeInTheDocument();
  });

  it('should delete a key and keep the success message', async () => {
    // Arrange
    const user = userEvent.setup();
    mockKeysApi();
    renderApp('/apigateway/api-keys');
    await user.click(await screen.findByRole('radio', { name: /partner/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete API key' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('API key partner was deleted.')).toBeInTheDocument();
  });
});

describe('Create API key page', () => {
  it('should refuse a custom key shorter than 20 characters', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockKeysApi();
    renderApp('/apigateway/api-keys/create');
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'mobile');

    // Act
    await user.click(screen.getByRole('radio', { name: /Custom/ }));
    await user.type(screen.getByRole('textbox', { name: 'Custom API key' }), 'short');
    await user.click(screen.getByRole('button', { name: 'Create API key' }));

    // Assert
    expect(await screen.findByText('Enter at least 20 characters.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', KEYS_API)).toEqual([]);
  });

  it('should create a generated key and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockKeysApi();
    renderApp('/apigateway/api-keys/create');

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), ' mobile ');
    await user.click(screen.getByRole('button', { name: 'Create API key' }));

    // Assert
    expect(await screen.findByText('Successfully created API key mobile.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'mobile' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', KEYS_API)).toEqual([
      { name: 'mobile', description: '', enabled: true, tags: {} },
    ]);
  });
});

describe('Import API keys page', () => {
  it('should import keys pasted as CSV', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockKeysApi();
    renderApp('/apigateway/api-keys/import');
    const csv = `name,key\npartner,${KEY_VALUE}`;

    // Act
    await user.click(await screen.findByRole('textbox', { name: 'CSV' }));
    await user.paste(csv);
    await user.click(screen.getByRole('button', { name: 'Import API keys' }));

    // Assert
    expect(await screen.findByText('Successfully imported 1 API key.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${KEYS_API}/import`)).toEqual([
      { csv, failOnWarnings: false },
    ]);
  });
});

describe('API key details page', () => {
  it('should not ask for the API key again after deleting it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockKeysApi({ [`DELETE ${KEYS_API}/k1mobile`]: { status: 204 } });
    renderApp('/apigateway/api-keys/k1mobile');
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'delete');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(/was deleted\./)).toBeInTheDocument();
    await screen.findByRole('heading', { name: /API keys/ });
    const calls = fetchMock.mock.calls.map(
      ([url, init]) => `${init?.method ?? 'GET'} ${String(url)}`,
    );
    const deleteIndex = calls.indexOf(`DELETE ${KEYS_API}/k1mobile`);
    expect(deleteIndex).toBeGreaterThan(-1);
    expect(calls.slice(deleteIndex + 1).filter((call) => call.includes('/k1mobile'))).toEqual([]);
  });

  it('should hide the key value until Show is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    mockKeysApi();
    renderApp('/apigateway/api-keys/k1mobile');
    expect(await screen.findByRole('heading', { level: 1, name: 'mobile' })).toBeInTheDocument();
    expect(screen.queryByText(KEY_VALUE)).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Show' }));

    // Assert
    expect(screen.getByText(KEY_VALUE)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Gold' })).toBeInTheDocument();
  });

  it('should disable the key from the Edit dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockKeysApi();
    renderApp('/apigateway/api-keys/k1mobile');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('checkbox', { name: /Status/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated API key mobile.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${KEYS_API}/k1mobile`)).toEqual([
      { enabled: false },
    ]);
  });

  it('should show a refused change in the Edit dialog and keep the typed name', async () => {
    // Arrange
    const user = userEvent.setup();
    mockKeysApi({
      [`PUT ${KEYS_API}/k1mobile`]: {
        status: 400,
        body: errorBody('BadRequestException', 'The name is refused.'),
      },
    });
    renderApp('/apigateway/api-keys/k1mobile');
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.type(dialog.getByRole('textbox', { name: 'Name' }), '-2');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    await expectErrorInDialog('Edit API key', {
      header: 'Failed to update API key mobile',
      message: 'The name is refused.',
    });
    expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue('mobile-2');
  });

  it('should offer only the plans the key is not in', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockKeysApi();
    renderApp('/apigateway/api-keys/k1mobile');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Add to usage plan' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: /Usage plan/ }));
    expect(dialog.queryByRole('option', { name: /Gold/ })).not.toBeInTheDocument();
    await user.click(await dialog.findByRole('option', { name: /Silver/ }));
    await user.click(dialog.getByRole('button', { name: 'Add to usage plan' }));

    // Assert
    expect(
      await screen.findByText('Successfully added API key mobile to usage plan Silver.'),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'POST', '/api/apigateway/usage-plans/p2silver/keys'),
    ).toEqual([{ keyId: 'k1mobile' }]);
  });

  it('should show a not found state for a missing key', async () => {
    // Arrange
    mockKeysApi();

    // Act
    renderApp('/apigateway/api-keys/missing');

    // Assert
    expect(await screen.findByText('API key not found')).toBeInTheDocument();
  });
});
