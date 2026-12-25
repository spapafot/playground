import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type {
  AsyncInvocation,
  FunctionDestination,
} from '../async-invocation/async-invocation-api';
import {
  createFunctionDetail,
  createFunctionPolicy,
  functionApiUrl,
  functionPageRoutes,
  queueArn,
} from '../lambda-test-data';
import type { PushTrigger } from '../triggers/trigger-types';

const FUNCTION_NAME = 'orders-api';
const BASE_PATH = `/lambda/functions/${FUNCTION_NAME}`;
const VERSION_PATH = `${BASE_PATH}/versions/1`;
const QUALIFIER = '?qualifier=1';
const PUSH_URL = functionApiUrl(FUNCTION_NAME, '/push-triggers');
const STATEMENTS_URL = functionApiUrl(FUNCTION_NAME, '/policy/statements');
const SETTINGS_URL = functionApiUrl(FUNCTION_NAME, '/async-invocation');
const FAILED_ARN = queueArn('failed');
const detail = createFunctionDetail(FUNCTION_NAME);

const scheduleTrigger: PushTrigger = {
  id: 'scheduler-1',
  source: 'scheduler',
  sourceArn: 'arn:aws:scheduler:us-east-1:000000000000:schedule/default/nightly',
  scheduleName: 'nightly',
  groupName: 'default',
  state: 'ENABLED',
  scheduleExpression: 'rate(1 day)',
  timezone: null,
};

const versionSettings: AsyncInvocation = {
  maximumRetryAttempts: 2,
  maximumEventAgeInSeconds: 21_600,
  onSuccessArn: null,
  onFailureArn: FAILED_ARN,
  deadLetterArn: FAILED_ARN,
};

const failureDestination: FunctionDestination = {
  condition: 'OnFailure',
  destinationArn: FAILED_ARN,
  eventSourceMappingUuid: null,
  eventSourceArn: null,
};

/** The function's routes, plus version 1 with its own triggers, policy and destinations. */
function versionRoutes(pushTriggers: PushTrigger[] = []) {
  return {
    ...functionPageRoutes(detail),
    [`${functionApiUrl(FUNCTION_NAME)}${QUALIFIER}`]: {
      body: { function: { ...detail, version: '1' } },
    },
    [`${PUSH_URL}${QUALIFIER}`]: { body: { pushTriggers } },
    [`${functionApiUrl(FUNCTION_NAME, '/event-source-mappings')}${QUALIFIER}`]: {
      body: { eventSourceMappings: [] },
    },
    [`${functionApiUrl(FUNCTION_NAME, '/destinations')}${QUALIFIER}`]: {
      body: { destinations: [failureDestination] },
    },
    [`${functionApiUrl(FUNCTION_NAME, '/policy')}${QUALIFIER}`]: {
      body: { policy: createFunctionPolicy({ document: null, statements: [] }) },
    },
    [`${SETTINGS_URL}${QUALIFIER}`]: { body: { asyncInvocation: versionSettings } },
    '/api/lambda/resource-options/queues': {
      body: { options: [{ arn: FAILED_ARN, name: 'failed' }] },
    },
  };
}

describe('the settings of a published version', () => {
  it("should list the version's own triggers and delete one with its qualifier", async () => {
    // Arrange
    const user = userEvent.setup();
    const deleteUrl = `${PUSH_URL}/${scheduleTrigger.id}${QUALIFIER}`;
    const fetchMock = mockApi({
      ...versionRoutes([scheduleTrigger]),
      [`DELETE ${deleteUrl}`]: { status: 204 },
    });
    renderApp(`${VERSION_PATH}?tab=configure&subtab=triggers`);
    await user.click(await screen.findByRole('checkbox', { name: 'Select nightly' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('The trigger was successfully deleted.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', deleteUrl)).toHaveLength(1);
  });

  it("should add a statement to the version's policy and go back to the version", async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...versionRoutes(),
      [`POST ${STATEMENTS_URL}${QUALIFIER}`]: { status: 201, body: { statement: {} } },
    });
    renderApp(`${VERSION_PATH}?tab=configure&subtab=permissions`);
    await user.click(await screen.findByRole('button', { name: 'Add individual permissions' }));
    await user.click(await screen.findByRole('radio', { name: /AWS account/ }));

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Statement ID' }), 'account-1');
    await user.type(screen.getByRole('textbox', { name: 'Principal' }), '000000000000');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(
      `The statement account-1 was added to the policy of function ${FUNCTION_NAME}:1.`,
    );
    expect(getRequestBodies(fetchMock, 'POST', `${STATEMENTS_URL}${QUALIFIER}`)).toHaveLength(1);
    expect(
      await screen.findByRole('heading', { level: 1, name: `${FUNCTION_NAME}:1` }),
    ).toBeVisible();
  });

  it('should edit the asynchronous settings of the version and keep its dead-letter queue', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...versionRoutes(),
      [`PUT ${SETTINGS_URL}${QUALIFIER}`]: { body: { asyncInvocation: versionSettings } },
    });
    renderApp(`${BASE_PATH}/edit/asynchronous-invocation${QUALIFIER}`);
    const hours = await screen.findByRole('spinbutton', { name: 'Maximum age of event, hours' });

    // Act
    await user.clear(hours);
    await user.type(hours, '1');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`Successfully updated the function ${FUNCTION_NAME}:1.`);
    expect(getRequestBodies(fetchMock, 'PUT', `${SETTINGS_URL}${QUALIFIER}`)).toEqual([
      { maximumEventAgeInSeconds: 3600 },
    ]);
  });

  it('should leave the dead-letter queue out of the form and show the version crumb', async () => {
    // Arrange
    mockApi(versionRoutes());

    // Act
    renderApp(`${BASE_PATH}/edit/asynchronous-invocation${QUALIFIER}`);

    // Assert
    await screen.findByRole('spinbutton', { name: 'Maximum age of event, hours' });
    expect(
      screen.queryByRole('button', { name: /Dead-letter queue service/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Version 1' })).toHaveAttribute('href', VERSION_PATH);
  });

  it("should show the version's destinations in its diagram and Destinations section", async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(versionRoutes());
    renderApp(`${VERSION_PATH}?tab=configure&subtab=destinations`);
    const table = await screen.findByRole('table', { name: 'Destinations' });
    expect(await within(table).findByRole('link', { name: 'failed' })).toBeVisible();
    const diagram = screen.getByRole('group', { name: 'Function diagram' });

    // Act
    await user.click(within(diagram).getByRole('button', { name: 'Add destination' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Add destination' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Version 1' })).toHaveAttribute('href', VERSION_PATH);
  });
});
