import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../../test/test-utils';
import { createLogGroupDetail, LAMBDA_GROUP_NAME, logsApiUrls } from '../../logs-test-data';
import {
  createSettingsDetail,
  createSubscriptionFilter,
  logSettingsApiUrls as urls,
} from './log-settings-test-data';

const GROUP_PATH = `/cloudwatch/log-groups/${encodeURIComponent(LAMBDA_GROUP_NAME)}`;
const FILTERS_URL = urls.subscriptionFilters(LAMBDA_GROUP_NAME);
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:shipper';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/CWLtoFirehose';

function mockGroup(extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`GET ${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}`]: {
      body: { logGroup: createLogGroupDetail(LAMBDA_GROUP_NAME) },
    },
    [logsApiUrls.logStreams(LAMBDA_GROUP_NAME)]: { body: { logStreams: [], nextToken: null } },
    [urls.settings(LAMBDA_GROUP_NAME)]: {
      body: { settings: createSettingsDetail(LAMBDA_GROUP_NAME) },
    },
    [urls.serviceRoles]: {
      body: {
        roles: [
          {
            name: 'CWLtoFirehose',
            arn: ROLE_ARN,
            servicePrincipals: ['logs.amazonaws.com'],
            createdAt: null,
          },
        ],
      },
    },
    '/api/lambda/functions': { body: { functions: [] } },
    ...extra,
  });
}

describe('subscription filters', () => {
  it('should edit a Lambda filter in place with the name fixed', async () => {
    // Arrange
    const user = userEvent.setup();
    const saved = createSubscriptionFilter('ship', { filterPattern: 'ERROR' });
    const fetchMock = mockGroup({
      [`GET ${FILTERS_URL}`]: { body: { subscriptionFilters: [saved] } },
      [`PUT ${FILTERS_URL}/ship`]: {
        body: { subscriptionFilter: { ...saved, filterPattern: 'WARN' } },
      },
    });

    // Act
    renderApp(`${GROUP_PATH}?tab=subscription-filters`);
    await user.click(await screen.findByRole('radio', { name: /ship/ }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('textbox', { name: 'Subscription filter name' }),
    ).toBeDisabled();
    const pattern = within(dialog).getByRole('textbox', { name: /Subscription filter pattern/ });
    await user.clear(pattern);
    await user.type(pattern, 'WARN');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Subscription filter ship was saved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${FILTERS_URL}/ship`)).toEqual([
      {
        filterPattern: 'WARN',
        destination: { type: 'lambda', functionArn: FUNCTION_ARN },
        loaded: {
          filterPattern: 'ERROR',
          destinationArn: FUNCTION_ARN,
          roleArn: null,
          distribution: 'ByLogStream',
        },
      },
    ]);
  });

  it('should explain a Firehose ARN of the wrong shape before sending it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({
      [`GET ${FILTERS_URL}`]: { body: { subscriptionFilters: [] } },
    });

    // Act
    renderApp(`${GROUP_PATH}?tab=subscription-filters`);
    await user.click((await screen.findAllByRole('button', { name: 'Create' }))[0] as HTMLElement);
    await user.click(screen.getByRole('menuitem', { name: 'Create Firehose subscription filter' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByRole('combobox', { name: 'Firehose stream ARN' }),
      'arn:aws:firehose:us-east-1:000000000000:stream/orders',
    );
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Subscription filter name' }),
      'ship',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Start streaming' }));

    // Assert
    expect(
      within(dialog).getByText(
        'Enter a Firehose stream ARN such as arn:aws:firehose:<region>:<account id>:deliverystream/<name>.',
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', FILTERS_URL)).toEqual([]);
  });

  it('should send to a Firehose stream from the list, also to one that decompresses', async () => {
    // Arrange
    const user = userEvent.setup();
    const streamArn = 'arn:aws:firehose:us-east-1:000000000000:deliverystream/orders';
    const created = createSubscriptionFilter('ship', {
      destinationArn: streamArn,
      destinationType: 'Firehose',
    });
    const fetchMock = mockGroup({
      [`GET ${FILTERS_URL}`]: { body: { subscriptionFilters: [created] } },
      [`POST ${FILTERS_URL}`]: { status: 201, body: { subscriptionFilter: created } },
      'GET /api/firehose/streams': {
        body: {
          streams: [
            {
              name: 'orders',
              arn: streamArn,
              status: 'ACTIVE',
              kinesisSource: null,
              transformation: { lambda: null, decompressesLogs: true, extractsMessages: true },
            },
          ],
        },
      },
    });
    renderApp(`${GROUP_PATH}?tab=subscription-filters`);
    expect(await screen.findByRole('link', { name: streamArn })).toHaveAttribute(
      'href',
      '/firehose/streams/details/orders',
    );
    await user.click(screen.getAllByRole('button', { name: 'Create' })[0] as HTMLElement);
    await user.click(screen.getByRole('menuitem', { name: 'Create Firehose subscription filter' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.click(within(dialog).getByRole('combobox', { name: 'Firehose stream ARN' }));
    await user.click(await screen.findByRole('option', { name: /^orders/ }));
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Subscription filter name' }),
      'ship',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Start streaming' }));

    // Assert
    await screen.findByText('Subscription filter ship was created.');
    expect(getRequestBodies(fetchMock, 'POST', FILTERS_URL)).toMatchObject([
      { name: 'ship', destination: { type: 'firehose', streamArn } },
    ]);
  });

  it('should take the typed ARN of a data stream while the list cannot be loaded', async () => {
    // Arrange
    const user = userEvent.setup();
    const streamArn = 'arn:aws:kinesis:us-east-1:000000000000:stream/orders';
    const fetchMock = mockGroup({
      [`GET ${FILTERS_URL}`]: { body: { subscriptionFilters: [] } },
      [`POST ${FILTERS_URL}`]: {
        status: 201,
        body: { subscriptionFilter: createSubscriptionFilter('ship') },
      },
      'GET /api/kinesis/streams': {
        status: 503,
        body: errorBody('EMULATOR_UNREACHABLE', 'Gone.'),
      },
    });
    renderApp(`${GROUP_PATH}?tab=subscription-filters`);
    await user.click((await screen.findAllByRole('button', { name: 'Create' }))[0] as HTMLElement);
    await user.click(screen.getByRole('menuitem', { name: 'Create Kinesis subscription filter' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText(/The data streams couldn't be loaded: Gone\./);

    // Act
    await user.type(
      within(dialog).getByRole('combobox', { name: 'Kinesis data stream ARN' }),
      streamArn,
    );
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Subscription filter name' }),
      'ship',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Start streaming' }));

    // Assert
    await screen.findByText('Subscription filter ship was created.');
    expect(getRequestBodies(fetchMock, 'POST', FILTERS_URL)).toMatchObject([
      { destination: { type: 'kinesis', streamArn } },
    ]);
  });

  it('should send a typed function name as the function ARN', async () => {
    // Arrange
    const user = userEvent.setup();
    const created = createSubscriptionFilter('ship');
    const fetchMock = mockGroup({
      [`GET ${FILTERS_URL}`]: { body: { subscriptionFilters: [] } },
      [`POST ${FILTERS_URL}`]: { status: 201, body: { subscriptionFilter: created } },
    });
    renderApp(`${GROUP_PATH}?tab=subscription-filters`);
    await user.click((await screen.findAllByRole('button', { name: 'Create' }))[0] as HTMLElement);
    await user.click(screen.getByRole('menuitem', { name: 'Create Lambda subscription filter' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('combobox', { name: 'Lambda function' }), 'shipper');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Subscription filter name' }),
      'ship',
    );

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Start streaming' }));

    // Assert
    expect(await screen.findByText('Subscription filter ship was created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', FILTERS_URL)).toEqual([
      {
        name: 'ship',
        filterPattern: '',
        destination: { type: 'lambda', functionArn: FUNCTION_ARN },
      },
    ]);
  });

  it('should put a taken new role name on the role field', async () => {
    // Arrange
    const user = userEvent.setup();
    const message =
      'A role named taken-role already exists. Choose it as an existing role or enter another name.';
    mockGroup({
      [`GET ${FILTERS_URL}`]: { body: { subscriptionFilters: [] } },
      [`POST ${FILTERS_URL}`]: { status: 400, body: errorBody('RoleNameTakenException', message) },
    });
    renderApp(`${GROUP_PATH}?tab=subscription-filters`);
    await user.click((await screen.findAllByRole('button', { name: 'Create' }))[0] as HTMLElement);
    await user.click(screen.getByRole('menuitem', { name: 'Create Kinesis subscription filter' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByRole('combobox', { name: 'Kinesis data stream ARN' }),
      'arn:aws:kinesis:us-east-1:000000000000:stream/orders',
    );
    const roleName = within(dialog).getByRole('textbox', { name: 'Service role name' });
    await user.clear(roleName);
    await user.type(roleName, 'taken-role');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Subscription filter name' }),
      'ship',
    );

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Start streaming' }));

    // Assert
    expect(await within(dialog).findByText(message)).toBeVisible();
    expect(roleName).toHaveAttribute('aria-invalid', 'true');
    expect(
      within(dialog).queryByText('A subscription filter with this name already exists.'),
    ).not.toBeInTheDocument();
  });

  it('should keep the stored role and stream when a Firehose filter is edited', async () => {
    // Arrange
    const user = userEvent.setup();
    const streamArn = 'arn:aws:firehose:us-east-1:000000000000:deliverystream/orders';
    const saved = createSubscriptionFilter('ship', {
      destinationArn: streamArn,
      destinationType: 'Firehose',
      roleArn: ROLE_ARN,
    });
    const fetchMock = mockGroup({
      [`GET ${FILTERS_URL}`]: { body: { subscriptionFilters: [saved] } },
      [`PUT ${FILTERS_URL}/ship`]: { body: { subscriptionFilter: saved } },
      'GET /api/firehose/streams': { body: { streams: [] } },
    });

    // Act
    renderApp(`${GROUP_PATH}?tab=subscription-filters`);
    await user.click(await screen.findByRole('radio', { name: /ship/ }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Subscription filter pattern' }),
      'WARN',
    );
    expect(
      await within(dialog).findByRole('button', { name: 'Refresh Firehose streams' }),
    ).toBeEnabled();
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Subscription filter ship was saved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${FILTERS_URL}/ship`)).toEqual([
      {
        filterPattern: 'WARN',
        destination: { type: 'firehose', streamArn, role: { roleArn: ROLE_ARN } },
        loaded: {
          filterPattern: '',
          destinationArn: streamArn,
          roleArn: ROLE_ARN,
          distribution: 'ByLogStream',
        },
      },
    ]);
  });

  it('should save over a destination that was changed elsewhere on purpose', async () => {
    // Arrange
    const user = userEvent.setup();
    const streamArn = 'arn:aws:firehose:us-east-1:000000000000:deliverystream/orders';
    const opened = createSubscriptionFilter('ship', {
      destinationArn: streamArn,
      destinationType: 'Firehose',
      roleArn: ROLE_ARN,
    });
    const changed = {
      ...opened,
      filterPattern: 'ERROR',
      destinationArn: `${streamArn}-elsewhere`,
    };
    const fetchMock = mockGroup(
      changedElsewhere({
        read: `GET ${FILTERS_URL}`,
        save: `PUT ${FILTERS_URL}/ship`,
        before: { subscriptionFilters: [opened] },
        after: { subscriptionFilters: [changed] },
        saved: { status: 200, body: { subscriptionFilter: changed } },
      }),
    );
    renderApp(`${GROUP_PATH}?tab=subscription-filters`);
    await user.click(await screen.findByRole('radio', { name: /ship/ }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('combobox', { name: 'Firehose stream ARN' }), '-mine');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await within(dialog).findByText(/The subscription filter changed since/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('textbox', { name: 'Subscription filter pattern' }),
    ).toHaveValue('ERROR');

    expect(within(dialog).getByText(`Destination ARN: ${streamArn}-elsewhere`)).toBeInTheDocument();

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Subscription filter ship was saved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${FILTERS_URL}/ship`)[1]).toEqual({
      filterPattern: 'ERROR',
      destination: {
        type: 'firehose',
        streamArn: `${streamArn}-mine`,
        role: { roleArn: ROLE_ARN },
      },
      loaded: {
        filterPattern: 'ERROR',
        destinationArn: `${streamArn}-elsewhere`,
        roleArn: ROLE_ARN,
        distribution: 'ByLogStream',
      },
    });
  });

  it('should send nothing when the edited filter is unchanged', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({
      [`GET ${FILTERS_URL}`]: {
        body: { subscriptionFilters: [createSubscriptionFilter('ship')] },
      },
    });
    renderApp(`${GROUP_PATH}?tab=subscription-filters`);
    await user.click(await screen.findByRole('radio', { name: /ship/ }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${FILTERS_URL}/ship`)).toEqual([]);
  });
});
