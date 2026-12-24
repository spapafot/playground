import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  ACCOUNT_ID,
  createEventSourceMapping,
  createFunctionDetail,
  functionApiUrl,
  functionPageRoutes,
  queueArn,
} from '../lambda-test-data';
import type { AsyncInvocation, FunctionDestination } from './async-invocation-api';

const FUNCTION_NAME = 'orders-api';
const BASE_PATH = `/lambda/functions/${FUNCTION_NAME}`;
const SETTINGS_URL = functionApiUrl(FUNCTION_NAME, '/async-invocation');
const DESTINATIONS_URL = functionApiUrl(FUNCTION_NAME, '/destinations');
const MAPPINGS_URL = functionApiUrl(FUNCTION_NAME, '/event-source-mappings');
const FAILED_ARN = queueArn('failed');
const STREAM_ARN = `arn:aws:dynamodb:us-east-1:${ACCOUNT_ID}:table/orders/stream/2026`;

function apiRoutes(
  settings: Partial<AsyncInvocation> = {},
  destinations: FunctionDestination[] = [],
) {
  const asyncInvocation: AsyncInvocation = {
    maximumRetryAttempts: 2,
    maximumEventAgeInSeconds: 21_600,
    onSuccessArn: null,
    onFailureArn: null,
    deadLetterArn: null,
    ...settings,
  };
  return {
    ...functionPageRoutes(createFunctionDetail(FUNCTION_NAME)),
    [SETTINGS_URL]: { body: { asyncInvocation } },
    [DESTINATIONS_URL]: { body: { destinations } },
    '/api/lambda/resource-options/queues': {
      body: { options: [{ arn: FAILED_ARN, name: 'failed' }] },
    },
  };
}

describe('AsyncInvocationSection', () => {
  it('should show the age, the retries and a linked dead-letter queue', async () => {
    mockApi(apiRoutes({ deadLetterArn: FAILED_ARN, maximumEventAgeInSeconds: 3725 }));

    renderApp(`${BASE_PATH}?tab=configure&subtab=asyncInvoke`);

    expect(await screen.findByText('1 h 2 min 5 sec')).toBeVisible();
    expect(screen.getByRole('link', { name: 'failed' })).toHaveAttribute(
      'href',
      '/sqs/queues/failed',
    );
  });
});

describe('EditAsyncInvocationPage', () => {
  it('should refuse an age outside the limits and save a valid one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...apiRoutes(),
      [`PUT ${SETTINGS_URL}`]: { body: { asyncInvocation: {} } },
    });
    renderApp(`${BASE_PATH}/edit/asynchronous-invocation`);
    const hours = await screen.findByRole('spinbutton', { name: 'Maximum age of event, hours' });
    const ageIds = screen
      .getAllByRole('spinbutton', { name: /^Maximum age of event/ })
      .map(({ id }) => id);
    expect(new Set(ageIds).size).toBe(3);

    // Act
    await user.clear(hours);
    await user.type(hours, '7');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Enter a time between 1 minute and 6 hours.')).toBeVisible();
    await user.clear(hours);
    await user.type(hours, '1');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the function ${FUNCTION_NAME}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_URL)).toEqual([
      { maximumEventAgeInSeconds: 3600 },
    ]);
  });

  it('should send the chosen dead-letter queue', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...apiRoutes(),
      [`PUT ${SETTINGS_URL}`]: { body: { asyncInvocation: {} } },
    });
    renderApp(`${BASE_PATH}/edit/asynchronous-invocation`);

    // Act
    await user.click(await screen.findByRole('button', { name: /Dead-letter queue service/ }));
    await user.click(await screen.findByRole('option', { name: 'Amazon SQS' }));
    await user.type(screen.getByRole('combobox', { name: 'Queue' }), FAILED_ARN);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`Successfully updated the function ${FUNCTION_NAME}.`);
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_URL)).toEqual([
      { deadLetterArn: FAILED_ARN },
    ]);
  });
});

describe('DestinationsSection', () => {
  const destination: FunctionDestination = {
    condition: 'OnFailure',
    destinationArn: FAILED_ARN,
    eventSourceMappingUuid: null,
    eventSourceArn: null,
  };

  it('should remove the selected destination and keep the success message', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...apiRoutes({}, [destination]),
      [`DELETE ${DESTINATIONS_URL}`]: { status: 204 },
    });
    renderApp(`${BASE_PATH}?tab=configure&subtab=destinations`);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select failed, On failure' }));
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    const dialog = screen.getByRole('dialog', { name: 'Remove destination' });
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    // Assert
    expect(await screen.findByText('The destination was successfully removed.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', DESTINATIONS_URL)).toEqual([
      { condition: 'OnFailure', eventSourceMappingUuid: null },
    ]);
  });

  it('should show the source of a trigger destination', async () => {
    mockApi(
      apiRoutes({}, [
        { ...destination, eventSourceMappingUuid: 'uuid-1', eventSourceArn: STREAM_ARN },
      ]),
    );

    renderApp(`${BASE_PATH}?tab=configure&subtab=destinations`);

    const table = await screen.findByRole('table', { name: 'Destinations' });
    expect(await within(table).findByRole('link', { name: 'orders' })).toHaveAttribute(
      'href',
      '/dynamodb/tables/orders',
    );
  });
});

describe('AddDestinationPage', () => {
  it('should add an on-failure queue with its permissions', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...apiRoutes(), [`PUT ${DESTINATIONS_URL}`]: { status: 204 } });
    renderApp(`${BASE_PATH}/add/destination`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save' }));
    expect(screen.getByText('Enter an ARN that starts with arn:aws:sqs:')).toBeVisible();
    await user.type(screen.getByRole('combobox', { name: 'Destination' }), FAILED_ARN);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(/destination failed was successfully added/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', DESTINATIONS_URL)).toEqual([
      {
        condition: 'OnFailure',
        eventSourceMappingUuid: null,
        destinationArn: FAILED_ARN,
        addRequiredPermissions: true,
      },
    ]);
  });

  it('should offer only stream triggers for event source mapping invocations', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...apiRoutes(),
      [MAPPINGS_URL]: {
        body: {
          eventSourceMappings: [
            createEventSourceMapping('orders-queue'),
            createEventSourceMapping('stream', { uuid: 'uuid-1', eventSourceArn: STREAM_ARN }),
          ],
        },
      },
      [`PUT ${DESTINATIONS_URL}`]: { status: 400, body: errorBody('Denied', 'No access') },
    });
    renderApp(`${BASE_PATH}/add/destination`);

    // Act
    await user.click(await screen.findByRole('radio', { name: /Event source mapping/ }));
    expect(screen.getByRole('radio', { name: /On success/ })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /Event source mapping/ }));
    expect(screen.getAllByRole('option')).toHaveLength(1);
    await user.click(screen.getByRole('option', { name: /orders/ }));
    await user.type(screen.getByRole('combobox', { name: 'Destination' }), FAILED_ARN);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('No access')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', DESTINATIONS_URL)).toMatchObject([
      { eventSourceMappingUuid: 'uuid-1', condition: 'OnFailure' },
    ]);
  });
});
