import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  allMetrics,
  cloudwatchApiUrls,
  createDashboardDetail,
  createDashboardSummary,
  createSeries,
} from '../cloudwatch-test-data';
import { FAVORITE_DASHBOARDS_KEY } from './dashboard-favorites';

const NAME = 'orders';
const PATH = `/cloudwatch/dashboards/${NAME}`;
const RENAME_URL = `${cloudwatchApiUrls.dashboard(NAME)}/rename`;
const body = {
  widgets: [{ type: 'text', x: 0, y: 0, width: 12, height: 2, properties: { markdown: 'Hi' } }],
};

function mockDashboard(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [cloudwatchApiUrls.dashboards]: { body: { dashboards: [createDashboardSummary(NAME)] } },
    [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
    [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Latency')] } },
    [cloudwatchApiUrls.dashboard(NAME)]: {
      body: { dashboard: createDashboardDetail(NAME, body) },
    },
    ...routes,
  });
}

async function chooseAction(user: ReturnType<typeof userEvent.setup>, action: string) {
  await user.click(await screen.findByRole('button', { name: 'Actions' }));
  await user.click(screen.getByRole('menuitem', { name: action }));
}

describe('Dashboard actions', () => {
  afterEach(() => {
    window.localStorage.removeItem(FAVORITE_DASHBOARDS_KEY);
  });

  it('should rename a dashboard, keep it a favorite and open it under its new name', async () => {
    // Arrange
    const user = userEvent.setup();
    window.localStorage.setItem(FAVORITE_DASHBOARDS_KEY, JSON.stringify([NAME]));
    const fetchMock = mockDashboard({
      [`POST ${RENAME_URL}`]: { body: { dashboard: createDashboardDetail('orders-v2', body) } },
      [cloudwatchApiUrls.dashboard('orders-v2')]: {
        body: { dashboard: createDashboardDetail('orders-v2', body) },
      },
    });
    renderApp(PATH);

    // Act
    await chooseAction(user, 'Rename dashboard');
    const dialog = screen.getByRole('dialog', { name: 'Rename dashboard' });
    const nameField = within(dialog).getByRole('textbox', { name: 'Dashboard name' });
    await user.clear(nameField);
    await user.type(nameField, 'orders-v2');
    await user.click(within(dialog).getByRole('button', { name: 'Rename' }));

    // Assert
    expect(
      await screen.findByText('Successfully renamed dashboard orders to orders-v2.'),
    ).toBeVisible();
    expect(await screen.findByRole('heading', { level: 1, name: 'orders-v2' })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', RENAME_URL)).toEqual([{ newName: 'orders-v2' }]);
    expect(window.localStorage.getItem(FAVORITE_DASHBOARDS_KEY)).toBe('["orders-v2"]');
    // The old name no longer exists, so its page must not ask for it again on the way out
    expect(getRequestBodies(fetchMock, 'GET', cloudwatchApiUrls.dashboard(NAME))).toHaveLength(1);
  });

  it('should show a taken name on the Name field when renaming', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDashboard({
      [`POST ${RENAME_URL}`]: {
        status: 409,
        body: errorBody('ResourceAlreadyExistsException', 'A dashboard named taken exists.'),
      },
    });
    renderApp(PATH);

    // Act
    await chooseAction(user, 'Rename dashboard');
    const dialog = screen.getByRole('dialog', { name: 'Rename dashboard' });
    const nameField = within(dialog).getByRole('textbox', { name: 'Dashboard name' });
    await user.clear(nameField);
    await user.type(nameField, 'taken');
    await user.click(within(dialog).getByRole('button', { name: 'Rename' }));

    // Assert
    expect(
      await within(dialog).findByText('A dashboard named taken already exists.'),
    ).toBeVisible();
  });

  it('should save the dashboard with its unsaved changes under another name', async () => {
    // Arrange
    const user = userEvent.setup();
    const copy = createDashboardDetail('orders-copy', { widgets: [] });
    const fetchMock = mockDashboard({
      [`POST ${cloudwatchApiUrls.dashboards}`]: { status: 201, body: { dashboard: copy } },
      [cloudwatchApiUrls.dashboard('orders-copy')]: { body: { dashboard: copy } },
    });
    renderApp(PATH);
    await user.click(await screen.findByRole('button', { name: 'Actions for Text' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));

    // Act
    await chooseAction(user, 'Save dashboard as');
    const dialog = screen.getByRole('dialog', { name: 'Save dashboard as' });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully saved dashboard orders-copy.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.dashboards)).toEqual([
      { name: 'orders-copy', body: '{"widgets":[]}' },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: 'orders-copy' })).toBeVisible();
  });

  it('should replace the widgets from the edited source and save them', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDashboard({
      [`PUT ${cloudwatchApiUrls.dashboard(NAME)}`]: { body: { validationMessages: [] } },
    });
    renderApp(PATH);
    await chooseAction(user, 'View/edit source');
    const dialog = screen.getByRole('dialog', { name: 'View/edit source' });
    const source = within(dialog).getByRole('textbox', { name: 'Dashboard source' });

    // Act
    fireEvent.change(source, { target: { value: '{"widgets": {}}' } });
    await user.click(within(dialog).getByRole('button', { name: 'Update' }));
    expect(
      within(dialog).getByText('The "widgets" field of the dashboard body must be an array.'),
    ).toBeVisible();
    const edited = {
      periodOverride: 'inherit',
      widgets: [{ type: 'text', x: 0, y: 0, width: 6, height: 2, properties: { markdown: 'Bye' } }],
    };
    fireEvent.change(source, { target: { value: JSON.stringify(edited) } });
    await user.click(within(dialog).getByRole('button', { name: 'Update' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(`Dashboard ${NAME} saved.`)).toBeVisible();
    const [request] = getRequestBodies(fetchMock, 'PUT', cloudwatchApiUrls.dashboard(NAME));
    expect(JSON.parse((request as { body: string }).body)).toEqual(edited);
  });

  it('should delete the dashboard and go back to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDashboard({
      [`DELETE ${cloudwatchApiUrls.dashboard(NAME)}`]: { status: 204 },
    });
    renderApp(PATH);

    // Act
    await chooseAction(user, 'Delete dashboard');
    const dialog = screen.getByRole('dialog', { name: 'Delete dashboard' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Successfully deleted dashboard ${NAME}.`)).toBeVisible();
    expect(
      await screen.findByRole('heading', { level: 1, name: /Custom Dashboards/ }),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', cloudwatchApiUrls.dashboard(NAME))).toHaveLength(
      1,
    );
    expect(getRequestBodies(fetchMock, 'GET', cloudwatchApiUrls.dashboard(NAME))).toHaveLength(1);
  });

  it('should star the dashboard from its page', async () => {
    const user = userEvent.setup();
    mockDashboard();
    renderApp(PATH);

    await user.click(await screen.findByRole('button', { name: `Add ${NAME} to favorites` }));

    expect(screen.getByRole('button', { name: `Remove ${NAME} from favorites` })).toBeVisible();
    expect(window.localStorage.getItem(FAVORITE_DASHBOARDS_KEY)).toBe(`["${NAME}"]`);
  });
});
