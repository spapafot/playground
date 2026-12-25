import { screen, within } from '@testing-library/react';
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
import type { PushTrigger } from './trigger-types';

const FUNCTION_NAME = 'orders-api';
const TRIGGERS_PATH = `/lambda/functions/${FUNCTION_NAME}?tab=configure&subtab=triggers`;
const PUSH_URL = functionApiUrl(FUNCTION_NAME, '/push-triggers');
const FUNCTION_MAPPINGS_URL = functionApiUrl(FUNCTION_NAME, '/event-source-mappings');
const MAPPINGS_URL = '/api/lambda/event-source-mappings';
const detail = createFunctionDetail(FUNCTION_NAME);
const mapping = createEventSourceMapping('orders');

const bucketTrigger: PushTrigger = {
  id: 's3-1',
  source: 's3',
  sourceArn: 'arn:aws:s3:::uploads',
  notificationName: 'new-files',
  events: ['s3:ObjectCreated:*'],
  prefix: 'in/',
  suffix: null,
};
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
const iotTrigger: PushTrigger = {
  id: 'iot:sensors',
  source: 'iot',
  sourceArn: 'arn:aws:iot:us-east-1:000000000000:rule/sensors',
  ruleName: 'sensors',
  sql: "SELECT * FROM 'sensors/#'",
  description: null,
  isEnabled: true,
  otherActionCount: 0,
};
const userPoolTrigger: PushTrigger = {
  id: 'cognito-1',
  source: 'cognito',
  sourceArn: 'arn:aws:cognito-idp:us-east-1:000000000000:userpool/us-east-1_abc',
  userPoolId: 'us-east-1_abc',
  userPoolName: 'customers',
  triggerTypes: ['PreSignUp'],
};

function mockTriggers(
  pushTriggers: PushTrigger[],
  extraRoutes: Parameters<typeof mockApi>[0] = {},
) {
  return mockApi({
    ...functionPageRoutes(detail),
    [PUSH_URL]: { body: { pushTriggers } },
    [FUNCTION_MAPPINGS_URL]: { body: { eventSourceMappings: [mapping] } },
    [`${MAPPINGS_URL}/${mapping.uuid}`]: { body: { eventSourceMapping: mapping } },
    ...extraRoutes,
  });
}

describe('TriggersSection', () => {
  it('should list the triggers of other services next to the mappings', async () => {
    // Arrange
    mockTriggers([bucketTrigger, scheduleTrigger]);

    // Act
    renderApp(TRIGGERS_PATH);

    // Assert
    const table = await screen.findByRole('table', { name: 'Triggers' });
    expect(await within(table).findByRole('link', { name: 'uploads' })).toHaveAttribute(
      'href',
      '/s3/buckets/uploads',
    );
    expect(within(table).getByRole('link', { name: 'orders' })).toBeInTheDocument();
    expect(within(table).getByText(/nightly/, { selector: 'span' })).toBeInTheDocument();
    expect(within(table).queryByText('ENABLED')).not.toBeInTheDocument();
    expect(within(table).getAllByText('Enabled').length).toBeGreaterThan(0);
    expect(within(table).getByText('new-files')).toBeInTheDocument();
  });

  it('should say that deleting a Scheduler trigger deletes the schedule', async () => {
    // Arrange
    const user = userEvent.setup();
    const deleteUrl = `${PUSH_URL}/${scheduleTrigger.id}`;
    const fetchMock = mockTriggers([scheduleTrigger], { [`DELETE ${deleteUrl}`]: { status: 204 } });
    renderApp(TRIGGERS_PATH);
    await user.click(await screen.findByRole('checkbox', { name: 'Select nightly' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/The schedule is deleted/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('The trigger was successfully deleted.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', deleteUrl)).toHaveLength(1);
  });

  it('should show an AWS IoT rule and say that deleting it deletes the rule', async () => {
    // Arrange
    const user = userEvent.setup();
    const deleteUrl = `${PUSH_URL}/${encodeURIComponent(iotTrigger.id)}`;
    const fetchMock = mockTriggers([iotTrigger], { [`DELETE ${deleteUrl}`]: { status: 204 } });
    renderApp(TRIGGERS_PATH);
    const table = await screen.findByRole('table', { name: 'Triggers' });
    expect(await within(table).findByText("SELECT * FROM 'sensors/#'")).toBeInTheDocument();
    expect(within(table).queryByText('ENABLED')).not.toBeInTheDocument();
    expect(within(table).getAllByText('Enabled').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('checkbox', { name: 'Select sensors' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/The rule is deleted/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('The trigger was successfully deleted.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', deleteUrl)).toHaveLength(1);
  });

  it('should report each trigger that could not be deleted', async () => {
    // Arrange
    const user = userEvent.setup();
    mockTriggers([bucketTrigger], {
      [`DELETE ${PUSH_URL}/${bucketTrigger.id}`]: { status: 204 },
      [`DELETE ${MAPPINGS_URL}/${mapping.uuid}`]: {
        status: 409,
        body: errorBody('ResourceInUseException', 'The mapping is being updated.'),
      },
    });
    renderApp(TRIGGERS_PATH);
    await user.click(await screen.findByRole('checkbox', { name: 'Select uploads' }));
    await user.click(screen.getByRole('checkbox', { name: 'Select orders' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('The trigger was successfully deleted.')).toBeVisible();
    expect(screen.getByText('The mapping is being updated.')).toBeVisible();
  });

  it('should leave the triggers of a user pool to Cognito', async () => {
    // Arrange
    const user = userEvent.setup();
    mockTriggers([userPoolTrigger]);
    renderApp(TRIGGERS_PATH);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: 'Select customers' }));

    // Assert
    expect(screen.getByRole('button', { name: /^Delete/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: /^Edit/ })).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('EditTriggerPage', () => {
  it('should save only the changed setting and go back to the triggers', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = `${MAPPINGS_URL}/${mapping.uuid}`;
    const fetchMock = mockTriggers([], {
      [`PATCH ${url}`]: { body: { eventSourceMapping: mapping } },
    });
    renderApp(TRIGGERS_PATH);
    await user.click(await screen.findByRole('checkbox', { name: 'Select orders' }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Edit trigger' })).toBeVisible();

    // Act
    const batchSize = await screen.findByRole('spinbutton', { name: 'Batch size' });
    await user.clear(batchSize);
    await user.type(batchSize, '5');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('The trigger orders was successfully updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', url)).toEqual([{ batchSize: 5 }]);
  });

  it('should keep the typed pollers when the provisioned mode changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = `${MAPPINGS_URL}/${mapping.uuid}`;
    const opened = { minimum: 1, maximum: 10 };
    const elsewhere = { minimum: 3, maximum: 20 };
    const fetchMock = mockTriggers([], {
      ...changedElsewhere({
        read: url,
        save: `PATCH ${url}`,
        before: { eventSourceMapping: { ...mapping, provisionedPollers: opened } },
        after: { eventSourceMapping: { ...mapping, provisionedPollers: elsewhere } },
        saved: { body: { eventSourceMapping: mapping } },
      }),
    });
    renderApp(`/lambda/event-source-mappings/${mapping.uuid}/edit`);
    const maximum = await screen.findByRole('spinbutton', { name: 'Maximum event pollers' });
    await user.clear(maximum);
    await user.type(maximum, '5');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/It has 3 to 20 event pollers now/)).toBeVisible();
    expect(maximum).toHaveValue(5);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('The trigger orders was successfully updated.')).toBeVisible();
    const typed = { minimum: 1, maximum: 5 };
    expect(getRequestBodies(fetchMock, 'PATCH', url)).toEqual([
      { provisionedPollers: typed, loaded: { provisionedPollers: opened } },
      { provisionedPollers: typed, loaded: { provisionedPollers: elsewhere } },
    ]);
  });
});

describe('Event source mappings', () => {
  const LIST_PATH = '/lambda/event-source-mappings';

  it('should list the mappings of every function', async () => {
    // Arrange
    mockTriggers([], { [MAPPINGS_URL]: { body: { eventSourceMappings: [mapping] } } });

    // Act
    renderApp(LIST_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: mapping.uuid })).toHaveAttribute(
      'href',
      `${LIST_PATH}/${mapping.uuid}`,
    );
    expect(screen.getByRole('link', { name: 'my-function' })).toBeInTheDocument();
  });

  it('should disable a mapping from its page', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = `${MAPPINGS_URL}/${mapping.uuid}`;
    const fetchMock = mockTriggers([], {
      [`PATCH ${url}`]: { body: { eventSourceMapping: mapping } },
    });
    renderApp(`${LIST_PATH}/${mapping.uuid}`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Disable' }));

    // Assert
    expect(await screen.findByText('The event source mapping is being disabled.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', url)).toEqual([{ enabled: false }]);
  });

  it('should delete a mapping and keep the success message', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = `${MAPPINGS_URL}/${mapping.uuid}`;
    let isDeleted = false;
    mockTriggers([], {
      [MAPPINGS_URL]: () => ({ body: { eventSourceMappings: isDeleted ? [] : [mapping] } }),
      [`DELETE ${url}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(LIST_PATH);
    await user.click(await screen.findByRole('radio', { name: new RegExp(mapping.uuid) }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`The event source mapping ${mapping.uuid} was deleted.`),
    ).toBeVisible();
  });

  it('should delete a mapping from its page and return to the list with the message', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = `${MAPPINGS_URL}/${mapping.uuid}`;
    let isDeleted = false;
    mockTriggers([], {
      [MAPPINGS_URL]: () => ({ body: { eventSourceMappings: isDeleted ? [] : [mapping] } }),
      // The deleted mapping's page refetches into a 404, as the API answers
      [url]: () =>
        isDeleted
          ? { status: 404, body: errorBody('ResourceNotFoundException', 'Mapping not found') }
          : { body: { eventSourceMapping: mapping } },
      [`DELETE ${url}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(`${LIST_PATH}/${mapping.uuid}`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`The event source mapping ${mapping.uuid} was deleted.`),
    ).toBeVisible();
    expect(await screen.findByRole('heading', { name: /Event source mappings/ })).toBeVisible();
  });

  it('should create a mapping for a chosen function', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTriggers([], {
      [MAPPINGS_URL]: { body: { eventSourceMappings: [] } },
      '/api/lambda/functions': { body: { functions: [detail] } },
      [`POST ${FUNCTION_MAPPINGS_URL}`]: { status: 201, body: { eventSourceMapping: mapping } },
    });
    renderApp(`${LIST_PATH}/create`);
    await user.click(await screen.findByRole('button', { name: /^Event source/ }));
    await user.click(screen.getByRole('option', { name: /SQS/ }));
    await user.type(screen.getByRole('combobox', { name: 'SQS queue' }), queueArn('orders'));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(screen.getByText('Choose a function.')).toBeInTheDocument();
    await user.type(
      screen.getByRole('combobox', { name: /Lambda function|Function/ }),
      FUNCTION_NAME,
    );
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText(
        `The event source mapping from orders to ${FUNCTION_NAME} was created.`,
      ),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', FUNCTION_MAPPINGS_URL)).toHaveLength(1);
  });
});

describe('EventSourceMappingPage', () => {
  it('should delete the mapping and open the list without asking for the mapping again', async () => {
    // Arrange
    const user = userEvent.setup();
    const mappingUrl = `${MAPPINGS_URL}/${mapping.uuid}`;
    const fetchMock = mockApi({
      [MAPPINGS_URL]: { body: { eventSourceMappings: [] } },
      [mappingUrl]: { body: { eventSourceMapping: mapping } },
      [`DELETE ${mappingUrl}`]: { status: 204 },
    });
    renderApp(`/lambda/event-source-mappings/${mapping.uuid}`);
    await user.click(await screen.findByRole('button', { name: 'Delete' }));

    // Act
    const dialog = screen.getByRole('dialog', { name: 'Delete event source mapping' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`The event source mapping ${mapping.uuid} was deleted.`),
    ).toBeVisible();
    expect(await screen.findByRole('heading', { name: /^Event source mappings/ })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'GET', mappingUrl)).toHaveLength(1);
  });
});
