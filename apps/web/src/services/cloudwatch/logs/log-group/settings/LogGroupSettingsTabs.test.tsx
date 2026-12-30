import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  renderApp,
  type MockApiResponse,
} from '../../../../../test/test-utils';
import { createLogGroupDetail, LAMBDA_GROUP_NAME, logsApiUrls } from '../../logs-test-data';
import {
  createIndexPolicy,
  createMetricFilter,
  createSettingsDetail,
  createSubscriptionFilter,
  logSettingsApiUrls as urls,
} from './log-settings-test-data';

const GROUP_PATH = `/cloudwatch/log-groups/${encodeURIComponent(LAMBDA_GROUP_NAME)}`;
const STREAM_ARN = 'arn:aws:kinesis:us-east-1:000000000000:stream/orders';

function mockGroup(extra: Record<string, MockApiResponse> = {}) {
  return mockApi({
    [`GET ${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}`]: {
      body: { logGroup: createLogGroupDetail(LAMBDA_GROUP_NAME, { metricFilterCount: 1 }) },
    },
    [logsApiUrls.logStreams(LAMBDA_GROUP_NAME)]: { body: { logStreams: [], nextToken: null } },
    [urls.settings(LAMBDA_GROUP_NAME)]: {
      body: {
        settings: createSettingsDetail(LAMBDA_GROUP_NAME, {
          subscriptionFilterCount: 2,
          dataProtectionStatus: 'ACTIVATED',
          accountRetentionPolicy: 'keep-a-year',
          hasTransformer: true,
        }),
      },
    },
    ...extra,
  });
}

describe('log group settings tabs', () => {
  it('should show the settings in the log group details', async () => {
    mockGroup();

    renderApp(GROUP_PATH);

    expect(await screen.findByText('keep-a-year')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View transformer' })).toHaveTextContent('On');
    expect(screen.getByRole('link', { name: 'Configure custom field indexes' })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Contributor Insights' })).toBeInTheDocument();
  });

  it('should open the tab the link names and delete a metric filter by its name', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({
      [`GET ${urls.metricFilters(LAMBDA_GROUP_NAME)}`]: {
        body: { metricFilters: [createMetricFilter('errors')] },
      },
      [`DELETE ${urls.metricFilter(LAMBDA_GROUP_NAME, 'errors')}`]: { status: 204 },
    });

    // Act
    renderApp(`${GROUP_PATH}?tab=metric-filters`);
    await user.click(await screen.findByRole('radio', { name: /errors/ }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Metric filter errors was deleted.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      urls.metricFilter(LAMBDA_GROUP_NAME, 'errors'),
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('should create a Kinesis subscription filter with a new role', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({
      [`GET ${urls.subscriptionFilters(LAMBDA_GROUP_NAME)}`]: {
        body: { subscriptionFilters: [] },
      },
      [`POST ${urls.subscriptionFilters(LAMBDA_GROUP_NAME)}`]: {
        status: 201,
        body: {
          subscriptionFilter: createSubscriptionFilter('ship', {
            destinationArn: STREAM_ARN,
            destinationType: 'Kinesis',
          }),
        },
      },
    });

    // Act
    renderApp(`${GROUP_PATH}?tab=subscription-filters`);
    await user.click((await screen.findAllByRole('button', { name: 'Create' }))[0] as HTMLElement);
    await user.click(screen.getByRole('menuitem', { name: 'Create Kinesis subscription filter' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByRole('combobox', { name: 'Kinesis data stream ARN' }),
      STREAM_ARN,
    );
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Subscription filter name' }),
      'ship',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Start streaming' }));

    // Assert
    expect(await screen.findByText('Subscription filter ship was created.')).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'POST', urls.subscriptionFilters(LAMBDA_GROUP_NAME));
    expect(body).toMatchObject({
      name: 'ship',
      filterPattern: '',
      distribution: 'ByLogStream',
      destination: {
        type: 'kinesis',
        streamArn: STREAM_ARN,
        role: { newRoleName: expect.stringMatching(/^CWLtoKinesisRole_/) },
      },
    });
  });

  it('should show a taken subscription filter name on its field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup({
      [`GET ${urls.subscriptionFilters(LAMBDA_GROUP_NAME)}`]: {
        body: { subscriptionFilters: [] },
      },
      [`POST ${urls.subscriptionFilters(LAMBDA_GROUP_NAME)}`]: {
        status: 409,
        body: errorBody('ResourceAlreadyExistsException', 'taken'),
      },
    });

    // Act
    renderApp(`${GROUP_PATH}?tab=subscription-filters`);
    await user.click((await screen.findAllByRole('button', { name: 'Create' }))[0] as HTMLElement);
    await user.click(screen.getByRole('menuitem', { name: 'Create Lambda subscription filter' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByRole('combobox', { name: /Lambda function/ }),
      'arn:aws:lambda:us-east-1:000000000000:function:shipper',
    );
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Subscription filter name' }),
      'ship',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Start streaming' }));

    // Assert
    expect(
      await within(dialog).findByText('A subscription filter with this name already exists.'),
    ).toBeInTheDocument();
  });

  it('should create a data protection policy from the empty tab', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({
      [`GET ${urls.dataProtection(LAMBDA_GROUP_NAME)}`]: { body: { policy: null } },
      [`PUT ${urls.dataProtection(LAMBDA_GROUP_NAME)}`]: {
        body: {
          policy: {
            dataIdentifiers: ['EmailAddress'],
            auditLogGroupName: null,
            lastUpdatedTime: null,
            document: '{}',
          },
        },
      },
      [logsApiUrls.logGroups]: { body: { logGroups: [] } },
    });

    // Act
    renderApp(`${GROUP_PATH}?tab=data-protection`);
    await user.click(await screen.findByRole('button', { name: 'Create data protection policy' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Activate data protection' }));
    expect(within(dialog).getByText('Choose at least one data identifier.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /Managed data identifiers/ }));
    await user.click(screen.getByRole('option', { name: 'Email address' }));
    await user.click(within(dialog).getByRole('button', { name: 'Activate data protection' }));

    // Assert
    expect(
      await screen.findByText(`The data protection policy of ${LAMBDA_GROUP_NAME} was saved.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', urls.dataProtection(LAMBDA_GROUP_NAME))).toEqual([
      { dataIdentifiers: ['EmailAddress'], auditLogGroupName: null, loaded: null },
    ]);
  });

  it('should name the category of each field index in words', async () => {
    // Arrange
    mockGroup({
      [urls.fieldIndexes(LAMBDA_GROUP_NAME)]: {
        body: {
          indexPolicy: createIndexPolicy(['requestId']),
          fieldIndexes: [
            {
              name: 'requestId',
              type: 'FIELD_INDEX',
              category: 'CUSTOM',
              firstEventTime: null,
              lastEventTime: null,
              lastScanTime: null,
            },
          ],
        },
      },
    });

    // Act
    renderApp(`${GROUP_PATH}?tab=field-indexes`);

    // Assert
    const table = await screen.findByRole('table');
    const row = await within(table).findByRole('row', { name: /requestId/ });
    expect(within(row).getByText('Custom')).toBeInTheDocument();
    expect(within(row).getByText('Field index')).toBeInTheDocument();
    expect(within(table).queryByText('CUSTOM')).not.toBeInTheDocument();
  });

  it('should refuse transformer JSON that is not a processor list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({
      [`GET ${urls.transformer(LAMBDA_GROUP_NAME)}`]: { body: { transformer: null } },
    });

    // Act
    renderApp(`${GROUP_PATH}?tab=transformer`);
    await user.click(await screen.findByRole('button', { name: 'Create transformer' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'JSON' }));
    fireEvent.change(within(dialog).getByLabelText('Processors'), {
      target: { value: '{"parseJSON": {}}' },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      within(dialog).getByText('Enter an array with at least one processor.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', urls.transformer(LAMBDA_GROUP_NAME))).toEqual([]);
  });

  it('should say that an Essentials log group has no data protection, without asking for it', async () => {
    // Arrange
    const fetchMock = mockGroup({
      [`GET ${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}`]: {
        body: {
          logGroup: createLogGroupDetail(LAMBDA_GROUP_NAME, {
            logGroupClass: 'INFREQUENT_ACCESS',
          }),
        },
      },
    });

    // Act
    renderApp(`${GROUP_PATH}?tab=data-protection`);

    // Assert
    expect(await screen.findByText('Data protection not available')).toBeVisible();
    expect(screen.getByText(/The log class of this log group is Essentials\./)).toBeVisible();
    const requestedUrls = fetchMock.mock.calls.map(([input]) => String(input));
    expect(requestedUrls.filter((url) => url.includes('/data-protection'))).toEqual([]);
  });
});
