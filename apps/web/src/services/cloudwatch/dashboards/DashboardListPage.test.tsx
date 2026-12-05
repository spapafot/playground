import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  cloudwatchApiUrls,
  createDashboardDetail,
  createDashboardSummary,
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

  it('should report a dashboard name that is taken', async () => {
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
    expect(await screen.findByText('Failed to create dashboard orders')).toBeInTheDocument();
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
});
