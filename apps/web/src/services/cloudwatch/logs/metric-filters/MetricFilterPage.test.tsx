import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { doubleClickNext } from '../../../../test/double-click';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  createMetricFilter,
  logSettingsApiUrls,
} from '../log-group/settings/log-settings-test-data';
import { createLogGroupDetail, LAMBDA_GROUP_NAME, logsApiUrls } from '../logs-test-data';

const ENCODED_GROUP = encodeURIComponent(LAMBDA_GROUP_NAME);
const CREATE_PATH = `/cloudwatch/log-groups/${ENCODED_GROUP}/metric-filters/create`;
const EDIT_PATH = `/cloudwatch/log-groups/${ENCODED_GROUP}/metric-filters/errors/edit`;

function mockGroup(extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`GET ${logsApiUrls.logGroup(LAMBDA_GROUP_NAME)}`]: {
      body: { logGroup: createLogGroupDetail(LAMBDA_GROUP_NAME) },
    },
    ...extra,
  });
}

async function fillMetric(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole('textbox', { name: 'Filter name' }), 'errors');
  await user.type(screen.getByRole('textbox', { name: 'Metric namespace' }), 'Orders');
  await user.type(screen.getByRole('textbox', { name: 'Metric name' }), 'Errors');
  await user.type(screen.getByRole('textbox', { name: 'Metric value' }), '1');
}

describe('MetricFilterPage', () => {
  it('should start from the filter pattern in the link and create the filter', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({
      [`POST ${logSettingsApiUrls.metricFilters(LAMBDA_GROUP_NAME)}`]: {
        status: 201,
        body: { metricFilter: createMetricFilter('errors') },
      },
    });

    // Act
    renderApp(`${CREATE_PATH}?filterPattern=${encodeURIComponent('ERROR')}`);
    expect(await screen.findByRole('textbox', { name: 'Filter pattern' })).toHaveValue('ERROR');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await fillMetric(user);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Create metric filter' }));

    // Assert
    expect(await screen.findByText('Metric filter errors was created.')).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'POST', logSettingsApiUrls.metricFilters(LAMBDA_GROUP_NAME)),
    ).toEqual([
      {
        name: 'errors',
        filterPattern: 'ERROR',
        metricNamespace: 'Orders',
        metricName: 'Errors',
        metricValue: '1',
        defaultValue: null,
        unit: null,
        dimensions: {},
      },
    ]);
  });

  it('should create nothing for a double click on "Next" before the review', async () => {
    // Arrange
    const user = userEvent.setup();
    const createPath = logSettingsApiUrls.metricFilters(LAMBDA_GROUP_NAME);
    const fetchMock = mockGroup({
      [`POST ${createPath}`]: { status: 201, body: { metricFilter: createMetricFilter('errors') } },
    });
    renderApp(`${CREATE_PATH}?filterPattern=ERROR`);
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await fillMetric(user);

    // Act
    await doubleClickNext('Create metric filter');

    // Assert
    expect(await screen.findByRole('button', { name: 'Create metric filter' })).toBeEnabled();
    expect(getRequestBodies(fetchMock, 'POST', createPath)).toEqual([]);
  });

  it('should keep the user on the metric step until its fields are filled', async () => {
    const user = userEvent.setup();
    mockGroup();

    renderApp(CREATE_PATH);
    await screen.findByRole('textbox', { name: 'Filter pattern' });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(screen.getByText('Enter a filter name.')).toBeInTheDocument();
    expect(screen.getByText('Enter a metric value.')).toBeInTheDocument();
  });

  it('should show a taken name on the filter name field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup({
      [`POST ${logSettingsApiUrls.metricFilters(LAMBDA_GROUP_NAME)}`]: {
        status: 409,
        body: errorBody('ResourceAlreadyExistsException', 'A metric filter named errors exists.'),
      },
    });

    // Act
    renderApp(CREATE_PATH);
    await screen.findByRole('textbox', { name: 'Filter pattern' });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await fillMetric(user);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Create metric filter' }));

    // Assert
    expect(
      await screen.findByText('A metric filter with this name already exists. Enter another name.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Filter name' })).toHaveValue('errors');
  });

  it('should edit a filter without changing its name', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({
      [`GET ${logSettingsApiUrls.metricFilter(LAMBDA_GROUP_NAME, 'errors')}`]: {
        body: { metricFilter: createMetricFilter('errors') },
      },
      [`PUT ${logSettingsApiUrls.metricFilter(LAMBDA_GROUP_NAME, 'errors')}`]: {
        body: { metricFilter: createMetricFilter('errors', { filterPattern: 'WARN' }) },
      },
    });

    // Act
    renderApp(EDIT_PATH);
    const pattern = await screen.findByRole('textbox', { name: 'Filter pattern' });
    await user.clear(pattern);
    await user.type(pattern, 'WARN');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('textbox', { name: 'Filter name' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Metric filter errors was updated.')).toBeInTheDocument();
    expect(
      getRequestBodies(
        fetchMock,
        'PUT',
        logSettingsApiUrls.metricFilter(LAMBDA_GROUP_NAME, 'errors'),
      ),
    ).toEqual([expect.objectContaining({ filterPattern: 'WARN', defaultValue: 0 })]);
  });

  it('should show a change made elsewhere and save over it on purpose', async () => {
    // Arrange: a dimension names a field of the pattern, and there is no default value with one
    const user = userEvent.setup();
    const filterUrl = logSettingsApiUrls.metricFilter(LAMBDA_GROUP_NAME, 'errors');
    const stored = createMetricFilter('errors', { defaultValue: null });
    const changed = { ...stored, filterPattern: 'WARN', dimensions: { Level: '$.level' } };
    const fetchMock = mockGroup(
      changedElsewhere({
        read: `GET ${filterUrl}`,
        save: `PUT ${filterUrl}`,
        before: { metricFilter: stored },
        after: { metricFilter: changed },
        saved: { status: 200, body: { metricFilter: changed } },
      }),
    );
    renderApp(EDIT_PATH);
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.type(screen.getByRole('textbox', { name: /^Default value/ }), '0');
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText('The metric filter changed since you opened this page'),
    ).toBeVisible();
    expect(screen.getByText('Filter pattern: WARN')).toBeVisible();
    expect(screen.getByText('Dimensions: Level = $.level')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Metric filter errors was updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', filterUrl)[1]).toMatchObject({
      filterPattern: stored.filterPattern,
      defaultValue: 0,
      dimensions: {},
      loaded: { filterPattern: 'WARN', defaultValue: null, dimensions: { Level: '$.level' } },
    });
  });

  it('should say when the edited filter does not exist', async () => {
    mockGroup({
      [`GET ${logSettingsApiUrls.metricFilter(LAMBDA_GROUP_NAME, 'errors')}`]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'The metric filter errors does not exist.'),
      },
    });

    renderApp(EDIT_PATH);

    expect(await screen.findByText('Metric filter not found')).toBeInTheDocument();
  });
});
