import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cloudwatchApiUrls, createDashboardDetail, createSeries } from '../../cloudwatch-test-data';

const DASHBOARD_NAME = 'functions';
const DASHBOARD_PATH = `/cloudwatch/dashboards/${DASHBOARD_NAME}`;

const invocationsWidget = {
  type: 'metric',
  x: 0,
  y: 0,
  width: 12,
  height: 6,
  properties: {
    title: 'Invocations',
    region: 'us-east-1',
    metrics: [['AWS/Lambda', 'Invocations', 'FunctionName', 'orders']],
  },
};
const functionVariable = {
  type: 'property',
  property: 'FunctionName',
  inputType: 'select',
  id: 'fn',
  label: 'Function',
  values: [{ value: 'orders' }, { value: 'payments', label: 'Payments' }],
  extra: 'kept',
};

interface MetricDataBody {
  queries: { dimensions?: { name: string; value: string }[] }[];
}
interface SavedBody {
  widgets: unknown[];
  variables?: Record<string, unknown>[];
}

function mockVariablesApi(body: unknown) {
  return mockApi({
    [cloudwatchApiUrls.dashboard(DASHBOARD_NAME)]: {
      body: { dashboard: createDashboardDetail(DASHBOARD_NAME, body) },
    },
    [`PUT ${cloudwatchApiUrls.dashboard(DASHBOARD_NAME)}`]: { body: { validationMessages: [] } },
    [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Invocations')] } },
  });
}

function graphedFunctions(fetchMock: ReturnType<typeof mockApi>): string[] {
  return (getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.metricData) as MetricDataBody[])
    .flatMap((body) => body.queries)
    .map((query) => query.dimensions?.find((dimension) => dimension.name === 'FunctionName'))
    .map((dimension) => dimension?.value ?? '');
}

describe('Dashboard variables', () => {
  it('should graph the chosen value and keep the stored widget on save', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockVariablesApi({
      widgets: [invocationsWidget],
      variables: [functionVariable],
    });
    renderApp(DASHBOARD_PATH);
    const variables = await screen.findByRole('group', { name: 'Dashboard variables' });

    // Act
    await user.click(within(variables).getByRole('button', { name: /Function/ }));
    await user.click(await screen.findByRole('option', { name: 'Payments' }));

    // Assert
    await waitFor(() => expect(graphedFunctions(fetchMock)).toContain('payments'));
    expect(graphedFunctions(fetchMock)[0]).toBe('orders');
  });

  it('should take a hidden variable value from the page address', async () => {
    // Arrange
    const hidden = { ...functionVariable, inputType: 'input', visible: false, values: undefined };
    const fetchMock = mockVariablesApi({ widgets: [invocationsWidget], variables: [hidden] });

    // Act
    renderApp(`${DASHBOARD_PATH}?var-fn=billing`);

    // Assert
    await waitFor(() => expect(graphedFunctions(fetchMock)).toEqual(['billing']));
    expect(screen.queryByRole('group', { name: 'Dashboard variables' })).not.toBeInTheDocument();
  });

  it('should create a variable from the Actions menu and save it with the dashboard', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockVariablesApi({ widgets: [invocationsWidget] });
    renderApp(DASHBOARD_PATH);
    await screen.findByRole('heading', { name: DASHBOARD_NAME, level: 1 });

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Create a variable' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create a variable' });
    await user.click(within(dialog).getByRole('button', { name: 'Add variable' }));
    expect(
      within(dialog).getByText('Enter the property the variable changes.'),
    ).toBeInTheDocument();
    fireEvent.change(
      within(dialog).getByRole('combobox', { name: 'Property that the variable changes' }),
      {
        target: { value: 'FunctionName' },
      },
    );
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Create your custom values' }), {
      target: { value: 'orders\npayments, Payments' },
    });
    expect(within(dialog).getByText('Changes 1 widget.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Add variable' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await waitFor(() =>
      expect(
        getRequestBodies(fetchMock, 'PUT', cloudwatchApiUrls.dashboard(DASHBOARD_NAME)),
      ).toHaveLength(1),
    );
    const [request] = getRequestBodies(
      fetchMock,
      'PUT',
      cloudwatchApiUrls.dashboard(DASHBOARD_NAME),
    ) as {
      body: string;
    }[];
    const saved = JSON.parse(request?.body ?? '{}') as SavedBody;
    expect(saved.widgets).toEqual([invocationsWidget]);
    expect(saved.variables).toEqual([
      {
        type: 'property',
        property: 'FunctionName',
        inputType: 'select',
        id: 'FunctionName',
        visible: true,
        values: [{ value: 'orders' }, { value: 'payments', label: 'Payments' }],
      },
    ]);
  });

  it('should delete a variable from Manage variables', async () => {
    // Arrange
    const user = userEvent.setup();
    mockVariablesApi({ widgets: [invocationsWidget], variables: [functionVariable] });
    renderApp(DASHBOARD_PATH);
    await screen.findByRole('group', { name: 'Dashboard variables' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Manage variables' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage variables' });
    await user.click(within(dialog).getByRole('radio', { name: 'fn' }));
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));

    // Assert
    expect(screen.queryByRole('group', { name: 'Dashboard variables' })).not.toBeInTheDocument();
    expect(
      screen.getByText('The dashboard has unsaved changes. Choose Save to keep them.'),
    ).toBeInTheDocument();
  });
});
