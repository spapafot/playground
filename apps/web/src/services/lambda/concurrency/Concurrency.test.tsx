import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createFunctionDetail, functionApiUrl, functionPageRoutes } from '../lambda-test-data';
import type { FunctionConcurrency } from './concurrency-api';

const FUNCTION_NAME = 'orders-api';
const BASE_PATH = `/lambda/functions/${FUNCTION_NAME}`;
const CONCURRENCY_URL = functionApiUrl(FUNCTION_NAME, '/concurrency');
const SECTION_PATH = `${BASE_PATH}?tab=configure&subtab=concurrency`;

function concurrencyRoutes(overrides: Partial<FunctionConcurrency> = {}) {
  const concurrency: FunctionConcurrency = {
    reserved: null,
    unreservedAccount: 1000,
    accountLimit: 1000,
    recursiveLoop: 'Terminate',
    provisioned: [],
    ...overrides,
  };
  return {
    ...functionPageRoutes(createFunctionDetail(FUNCTION_NAME)),
    [CONCURRENCY_URL]: { body: { concurrency } },
  };
}

const PROVISIONED = {
  qualifier: 'live',
  requested: 3,
  available: 3,
  allocated: 3,
  status: 'READY',
  statusReason: null,
  lastModified: null,
};

describe('ConcurrencySection', () => {
  it('should show the account concurrency, the provisioned list and recursion detection', async () => {
    // Arrange
    mockApi(concurrencyRoutes({ provisioned: [PROVISIONED] }));

    // Act
    renderApp(SECTION_PATH);

    // Assert
    expect(await screen.findByText('Use unreserved account concurrency')).toBeVisible();
    expect(screen.getByText('1000')).toBeVisible();
    expect(screen.getByText('Terminate recursive loops')).toBeVisible();
    const table = screen.getByRole('table', { name: 'Provisioned concurrency configurations' });
    expect(within(table).getByRole('link', { name: 'live' })).toHaveAttribute(
      'href',
      `${BASE_PATH}/aliases/live`,
    );
    expect(within(table).getByText('Ready')).toBeVisible();
  });

  it('should remove a provisioned configuration and say so', async () => {
    // Arrange
    const user = userEvent.setup();
    const deleteUrl = functionApiUrl(FUNCTION_NAME, '/provisioned-concurrency/live');
    const fetchMock = mockApi({
      ...concurrencyRoutes({ provisioned: [PROVISIONED] }),
      [`DELETE ${deleteUrl}`]: { status: 204 },
    });
    renderApp(SECTION_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select live' }));
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    const dialog = screen.getByRole('dialog', { name: 'Remove provisioned concurrency' });
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    // Assert
    expect(
      await screen.findByText('The provisioned concurrency of live was removed.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', deleteUrl)).toHaveLength(1);
  });

  it('should show the error when the settings cannot be read', async () => {
    // Arrange
    mockApi({
      ...concurrencyRoutes(),
      [CONCURRENCY_URL]: { status: 400, body: errorBody('Broken', 'No settings today') },
    });

    // Act
    renderApp(SECTION_PATH);

    // Assert
    expect(await screen.findByText(/No settings today/)).toBeVisible();
  });
});

describe('Throttle', () => {
  it('should set reserved concurrency to 0 after a confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...concurrencyRoutes(),
      [`PUT ${CONCURRENCY_URL}`]: { status: 204 },
    });
    renderApp(BASE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Throttle' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    // Assert
    expect(await screen.findByText(/is throttled/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', CONCURRENCY_URL)).toEqual([{ reserved: 0 }]);
  });
});

describe('EditConcurrencyPage', () => {
  it('should refuse more than the account can spare', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(concurrencyRoutes());
    renderApp(`${BASE_PATH}/edit/concurrency`);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Reserve concurrency' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Reserved concurrency' }), '901');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(screen.getByText('Enter a whole number from 0 to 900.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', CONCURRENCY_URL)).toEqual([]);
  });

  it('should send null to go back to unreserved concurrency', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...concurrencyRoutes({ reserved: 5, unreservedAccount: 995 }),
      [`PUT ${CONCURRENCY_URL}`]: { status: 204 },
    });
    renderApp(`${BASE_PATH}/edit/concurrency`);

    // Act
    await user.click(
      await screen.findByRole('radio', { name: 'Use unreserved account concurrency' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the function ${FUNCTION_NAME}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', CONCURRENCY_URL)).toEqual([{ reserved: null }]);
  });
});

describe('EditRecursiveLoopPage', () => {
  it('should allow recursive loops after a warning', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = functionApiUrl(FUNCTION_NAME, '/recursive-loop');
    const fetchMock = mockApi({ ...concurrencyRoutes(), [`PUT ${url}`]: { status: 204 } });
    renderApp(`${BASE_PATH}/edit/recursive-loop-detection`);

    // Act
    await user.click(await screen.findByRole('radio', { name: /Allow recursive loops/ }));
    expect(screen.getByText(/keeps running until you throttle it/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([{ recursiveLoop: 'Allow' }]),
    );
  });
});

describe('EditProvisionedConcurrencyPage', () => {
  it('should save the new number for the qualifier being edited', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = functionApiUrl(FUNCTION_NAME, '/provisioned-concurrency/live');
    const fetchMock = mockApi({
      ...concurrencyRoutes({ provisioned: [PROVISIONED] }),
      [`PUT ${url}`]: { status: 204 },
    });
    renderApp(`${BASE_PATH}/edit/provisioned-concurrency?qualifier=live`);
    const count = await screen.findByRole('spinbutton', { name: 'Provisioned concurrency' });

    // Act
    await user.clear(count);
    await user.type(count, '5');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Provisioned concurrency for live was saved.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([{ concurrentExecutions: 5 }]);
  });
});
