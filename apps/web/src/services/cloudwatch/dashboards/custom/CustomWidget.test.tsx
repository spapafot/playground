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
  forms?: Record<string, string>;
}

function widgetWithHtml() {
  return { ...customWidget, properties: { ...customWidget.properties, endpoint: 'widgetFn' } };
}

/** jsdom doesn't load srcdoc, so the test puts the frame's document in place as a browser would. */
async function loadFrame(title: string): Promise<Document> {
  const frame = (await screen.findByTitle(title)) as HTMLIFrameElement;
  const doc = frame.contentDocument as Document;
  const parsed = new DOMParser().parseFromString(frame.getAttribute('srcdoc') ?? '', 'text/html');
  doc.replaceChild(doc.importNode(parsed.documentElement, true), doc.documentElement);
  fireEvent.load(frame);
  return doc;
}

type CallResponder = (body: CallBody) => CustomWidgetResult;

function mockCustomApi(widgets: unknown[], result: CustomWidgetResult | CallResponder) {
  return mockApi({
    [cloudwatchApiUrls.dashboard(DASHBOARD_NAME)]: {
      body: { dashboard: createDashboardDetail(DASHBOARD_NAME, { widgets }) },
    },
    [`PUT ${cloudwatchApiUrls.dashboard(DASHBOARD_NAME)}`]: { body: { validationMessages: [] } },
    [`POST ${CALL_URL}`]: ({ body }) => ({
      body: { result: typeof result === 'function' ? result(body as CallBody) : result },
    }),
    '/api/lambda/functions': {
      body: { functions: [{ functionName: 'customWidgetHello', functionArn: FUNCTION_ARN }] },
    },
  });
}

describe('Custom widgets', () => {
  it("should call the widget's function and show its HTML in a frame that runs no scripts", async () => {
    // Arrange
    const fetchMock = mockCustomApi([customWidget], { kind: 'html', content: '<h1>Hi</h1>' });

    // Act
    renderApp(DASHBOARD_PATH);

    // Assert
    const frame = await screen.findByTitle('Hello');
    // Same origin lets the console add its action listeners; no allow-scripts keeps scripts off
    expect(frame).toHaveAttribute('sandbox', 'allow-same-origin');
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

  it("should ask for an action's confirmation, call its function and show the answer in a pop-up", async () => {
    // Arrange
    const user = userEvent.setup();
    const html =
      '<input name="region" value="eu-west-1"><a class="btn">Reboot</a>' +
      '<cwdb-action action="call" endpoint="rebootInstance" display="popup" ' +
      'confirmation="Reboot the instance?">{ "instanceId": "i-1" }</cwdb-action>';
    const fetchMock = mockCustomApi([widgetWithHtml()], (body) =>
      body.endpoint === 'rebootInstance'
        ? { kind: 'markdown', content: '# Rebooted' }
        : { kind: 'html', content: html },
    );
    renderApp(DASHBOARD_PATH);
    const doc = await loadFrame('Hello');

    // Act
    fireEvent.click(within(doc.body).getByRole('button', { name: 'Reboot' }));
    const confirmation = await screen.findByRole('dialog', { name: 'Confirm action' });
    expect(within(confirmation).getByText('Reboot the instance?')).toBeInTheDocument();
    await user.click(within(confirmation).getByRole('button', { name: 'Confirm' }));

    // Assert
    const popup = await screen.findByRole('dialog', { name: 'Hello' });
    expect(await within(popup).findByRole('heading', { name: 'Rebooted' })).toBeInTheDocument();
    const bodies = getRequestBodies(fetchMock, 'POST', CALL_URL) as CallBody[];
    expect(bodies.at(-1)).toMatchObject({
      endpoint: 'rebootInstance',
      params: { instanceId: 'i-1' },
      forms: { region: 'eu-west-1' },
      widgetContext: { dashboardName: DASHBOARD_NAME, widgetId: 'widget-1' },
    });
  });

  it("should replace the widget's content with what an action's function answers", async () => {
    mockCustomApi([widgetWithHtml()], (body) =>
      body.endpoint === 'nextPage'
        ? { kind: 'markdown', content: '# Page 2' }
        : {
            kind: 'html',
            content:
              '<a>Next</a><cwdb-action action="call" endpoint="nextPage">{"page": 2}</cwdb-action>',
          },
    );
    renderApp(DASHBOARD_PATH);
    const doc = await loadFrame('Hello');

    fireEvent.click(within(doc.body).getByRole('button', { name: 'Next' }));

    expect(await screen.findByRole('heading', { name: 'Page 2' })).toBeInTheDocument();
    expect(screen.queryByTitle('Hello')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it("should show a function's documentation and fill in the parameters from its example", async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCustomApi([], {
      kind: 'html',
      content: '## Says hello\n\n```yaml\nname: orders\n```',
    });
    renderApp(DASHBOARD_PATH);
    await screen.findByText('This dashboard is empty');
    await user.click(screen.getAllByRole('button', { name: 'Add widget' })[0] as HTMLElement);
    const chooser = await screen.findByRole('dialog', { name: 'Add widget' });
    await user.click(within(chooser).getByText('Custom widget'));
    await user.click(within(chooser).getByRole('button', { name: 'Next' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add custom widget' });

    // Act
    await user.type(
      within(dialog).getByRole('combobox', { name: 'Lambda function' }),
      FUNCTION_ARN,
    );
    await user.click(within(dialog).getByRole('button', { name: 'Get documentation' }));

    // Assert
    expect(await within(dialog).findByRole('heading', { name: 'Says hello' })).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Parameters')).toHaveValue('{\n  "name": "orders"\n}');
    const [body] = getRequestBodies(fetchMock, 'POST', CALL_URL) as CallBody[];
    expect(body).toMatchObject({ endpoint: FUNCTION_ARN, params: { describe: true } });
  });
});
