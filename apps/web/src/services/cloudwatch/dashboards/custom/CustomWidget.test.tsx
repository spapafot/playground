import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cloudwatchApiUrls, createDashboardDetail } from '../../cloudwatch-test-data';
import type { CustomWidgetResult } from './custom-widget';

const DASHBOARD_NAME = 'ops';
const DASHBOARD_PATH = `/cloudwatch/dashboards/${DASHBOARD_NAME}`;
const CALL_URL = '/api/cloudwatch/custom-widgets/call';
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:customWidgetHello';
const customWidget = {
  type: 'custom',
  x: 0,
  y: 0,
  width: 12,
  height: 6,
  properties: {
    title: 'Hello',
    endpoint: FUNCTION_ARN,
    params: { name: 'orders' },
    updateOn: { refresh: true, resize: false, timeRange: true },
  },
};

interface CallBody {
  endpoint: string;
  params: Record<string, unknown>;
  widgetContext: { dashboardName: string; widgetId: string; title: string };
}

function mockCustomApi(widgets: unknown[], result: CustomWidgetResult) {
  return mockApi({
    [cloudwatchApiUrls.dashboard(DASHBOARD_NAME)]: {
      body: { dashboard: createDashboardDetail(DASHBOARD_NAME, { widgets }) },
    },
    [`PUT ${cloudwatchApiUrls.dashboard(DASHBOARD_NAME)}`]: { body: { validationMessages: [] } },
    [`POST ${CALL_URL}`]: { body: { result } },
    '/api/lambda/functions': {
      body: { functions: [{ functionName: 'customWidgetHello', functionArn: FUNCTION_ARN }] },
    },
  });
}

describe('Custom widgets', () => {
  it("should call the widget's function and show its HTML in a sandboxed frame", async () => {
    // Arrange
    const fetchMock = mockCustomApi([customWidget], { kind: 'html', content: '<h1>Hi</h1>' });

    // Act
    renderApp(DASHBOARD_PATH);

    // Assert
    const frame = await screen.findByTitle('Hello');
    expect(frame).toHaveAttribute('sandbox', '');
    expect(frame.getAttribute('srcdoc')).toContain('<h1>Hi</h1>');
    const [body] = getRequestBodies(fetchMock, 'POST', CALL_URL) as CallBody[];
    expect(body).toMatchObject({
      endpoint: FUNCTION_ARN,
      params: { name: 'orders' },
      widgetContext: { dashboardName: DASHBOARD_NAME, widgetId: 'widget-1', title: 'Hello' },
    });
  });

  it('should show Markdown with the text widget renderer and function errors as an alert', async () => {
    mockCustomApi([customWidget], { kind: 'markdown', content: '# Orders are fine' });
    renderApp(DASHBOARD_PATH);

    expect(await screen.findByRole('heading', { name: 'Orders are fine' })).toBeInTheDocument();
  });

  it('should show the error the function returned', async () => {
    mockCustomApi([customWidget], { kind: 'error', errorType: 'Error', message: 'No data' });

    renderApp(DASHBOARD_PATH);

    expect(await screen.findByText('The function returned an error.')).toBeInTheDocument();
    expect(screen.getByText('Error: No data')).toBeInTheDocument();
  });

  it('should add a custom widget with its function and parameters', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCustomApi([], { kind: 'html', content: '<p>Preview</p>' });
    renderApp(DASHBOARD_PATH);
    await screen.findByText('This dashboard is empty');

    // Act
    await user.click(screen.getAllByRole('button', { name: 'Add widget' })[0] as HTMLElement);
    const chooser = await screen.findByRole('dialog', { name: 'Add widget' });
    await user.click(within(chooser).getByText('Custom widget'));
    await user.click(within(chooser).getByRole('button', { name: 'Next' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add custom widget' });
    fireEvent.change(within(dialog).getByLabelText('Parameters'), { target: { value: '[1]' } });
    await user.click(within(dialog).getByRole('button', { name: 'Create widget' }));
    expect(within(dialog).getByText('Choose a function or enter its ARN.')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Enter the parameters as a JSON object, such as {"name": "value"}.'),
    ).toBeInTheDocument();
    await user.type(
      within(dialog).getByRole('combobox', { name: 'Lambda function' }),
      FUNCTION_ARN,
    );
    fireEvent.change(within(dialog).getByLabelText('Parameters'), {
      target: { value: '{"name": "orders"}' },
    });
    await user.click(within(dialog).getByRole('checkbox', { name: /Resize/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Create widget' }));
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
    ) as { body: string }[];
    const saved = JSON.parse(request?.body ?? '{}') as { widgets: unknown[] };
    expect(saved.widgets).toEqual([
      {
        type: 'custom',
        x: 0,
        y: 0,
        width: 12,
        height: 6,
        properties: {
          endpoint: FUNCTION_ARN,
          params: { name: 'orders' },
          updateOn: { refresh: true, resize: false, timeRange: true },
        },
      },
    ]);
  });
});
