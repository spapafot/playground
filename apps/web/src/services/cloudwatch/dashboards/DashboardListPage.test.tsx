import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  allMetrics,
  cloudwatchApiUrls,
  createDashboardDetail,
  createDashboardSummary,
  CUSTOM_NAMESPACE,
} from '../cloudwatch-test-data';

const LIST_PATH = '/cloudwatch/dashboards';

describe('DashboardListPage', () => {
  it('should show the empty state of capture 12', async () => {
    mockApi({
      [cloudwatchApiUrls.dashboards]: { body: { dashboards: [] } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    });

    renderApp(LIST_PATH);

    expect(await screen.findByText('No dashboards')).toBeInTheDocument();
    expect(screen.getByText('You have not created any dashboards.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Read more about Dashboards/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Custom Dashboards/ })).toHaveTextContent(
      '(0)',
    );
  });

  it('should list dashboards with their last update', async () => {
    mockApi({
      [cloudwatchApiUrls.dashboards]: { body: { dashboards: [createDashboardSummary('orders')] } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    });

    renderApp(LIST_PATH);

    expect(await screen.findByRole('link', { name: 'orders' })).toHaveAttribute(
      'href',
      '/cloudwatch/dashboards/orders',
    );
    expect(screen.getByText('2026-11-15 08:29:46')).toBeInTheDocument();
  });

  it('should reject a name with invalid characters', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.dashboards]: { body: { dashboards: [] } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    });
    renderApp(LIST_PATH);
    await user.click((await screen.findAllByRole('button', { name: 'Create dashboard' }))[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Create new dashboard' });

    // Act
    await user.type(within(dialog).getByRole('textbox', { name: 'Dashboard name' }), 'my board');
    await user.click(within(dialog).getByRole('button', { name: 'Create dashboard' }));

    // Assert
    expect(within(dialog).getAllByText(/Valid characters in dashboard names/)).toHaveLength(2);
    expect(getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.dashboards)).toEqual([]);
  });

  it('should create a dashboard with tags and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.dashboards]: { body: { dashboards: [] } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [`POST ${cloudwatchApiUrls.dashboards}`]: {
        status: 201,
        body: { dashboard: createDashboardDetail('orders_2026', { widgets: [] }) },
      },
      [cloudwatchApiUrls.dashboard('orders_2026')]: {
        body: { dashboard: createDashboardDetail('orders_2026', { widgets: [] }) },
      },
    });
    renderApp(LIST_PATH);
    await user.click((await screen.findAllByRole('button', { name: 'Create dashboard' }))[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Create new dashboard' });
    expect(within(dialog).getByText('No tags associated with the resource.')).toBeVisible();
    expect(within(dialog).getByText('You can add up to 50 tags.')).toBeVisible();

    // Act
    await user.type(within(dialog).getByRole('textbox', { name: 'Dashboard name' }), 'orders_2026');
    await user.click(within(dialog).getByRole('button', { name: 'Add new tag' }));
    await user.type(within(dialog).getByPlaceholderText('Enter key'), 'team');
    await user.type(within(dialog).getByPlaceholderText('Enter value'), 'orders');
    await user.click(within(dialog).getByRole('button', { name: 'Create dashboard' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'orders_2026' })).toBeVisible();
    expect(screen.getByText('This dashboard is empty')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.dashboards)).toEqual([
      { name: 'orders_2026', tags: { team: 'orders' } },
    ]);
  });

  it('should show a taken dashboard name on the Name field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [cloudwatchApiUrls.dashboards]: { body: { dashboards: [] } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [`POST ${cloudwatchApiUrls.dashboards}`]: {
        status: 409,
        body: errorBody('ResourceAlreadyExistsException', 'A dashboard named orders exists.'),
      },
    });
    renderApp(LIST_PATH);
    await user.click((await screen.findAllByRole('button', { name: 'Create dashboard' }))[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Create new dashboard' });

    // Act
    await user.type(within(dialog).getByRole('textbox', { name: 'Dashboard name' }), 'orders');
    await user.click(within(dialog).getByRole('button', { name: 'Create dashboard' }));

    // Assert
    expect(
      await within(dialog).findByText('A dashboard named orders already exists.'),
    ).toBeInTheDocument();
  });

  it('should delete the selected dashboards after confirming', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.dashboards]: { body: { dashboards: [createDashboardSummary('orders')] } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [`DELETE ${cloudwatchApiUrls.dashboard('orders')}`]: { status: 204 },
    });
    renderApp(LIST_PATH);
    await user.click(await screen.findByRole('checkbox', { name: 'Select dashboard orders' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted dashboard orders.')).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'DELETE', cloudwatchApiUrls.dashboard('orders')),
    ).toHaveLength(1);
  });

  it('should keep the success message when the deleted dashboard leaves the list', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [cloudwatchApiUrls.dashboards]: () => ({
        body: { dashboards: isDeleted ? [] : [createDashboardSummary('orders')] },
      }),
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [`DELETE ${cloudwatchApiUrls.dashboard('orders')}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(LIST_PATH);
    await user.click(await screen.findByRole('checkbox', { name: 'Select dashboard orders' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted dashboard orders.')).toBeVisible();
    expect(await screen.findByText('No dashboards')).toBeInTheDocument();
  });

  it('should star a dashboard as a favorite', async () => {
    // Arrange
    const user = userEvent.setup();
    window.localStorage.removeItem('playground.cloudwatch.favoriteDashboards');
    mockApi({
      [cloudwatchApiUrls.dashboards]: { body: { dashboards: [createDashboardSummary('orders')] } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    });
    renderApp(LIST_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Add orders to favorites' }));

    // Assert
    expect(screen.getByRole('button', { name: 'Remove orders from favorites' })).toBeVisible();
    expect(window.localStorage.getItem('playground.cloudwatch.favoriteDashboards')).toBe(
      '["orders"]',
    );
    window.localStorage.removeItem('playground.cloudwatch.favoriteDashboards');
  });

  it('should list an automatic dashboard per namespace with metrics', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [cloudwatchApiUrls.dashboards]: { body: { dashboards: [] } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
    });
    renderApp(LIST_PATH);

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Automatic dashboards' }));

    // Assert
    const table = await screen.findByRole('table', { name: 'Automatic dashboards' });
    expect(await within(table).findByRole('link', { name: 'Lambda' })).toHaveAttribute(
      'href',
      '/cloudwatch/dashboards/automatic/AWS%2FLambda',
    );
    expect(within(table).getByRole('link', { name: CUSTOM_NAMESPACE })).toBeInTheDocument();
  });
});
