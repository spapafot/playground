import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildCustomWidgetEvent,
  createCustomWidgetsService,
  readCustomWidgetPayload,
  type CustomWidgetCall,
} from './custom-widgets-service.js';

const lambdaMock = mockClient(LambdaClient);
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:111122223333:function:customWidgetHello';
const call: CustomWidgetCall = {
  endpoint: FUNCTION_ARN,
  params: { name: 'orders' },
  widgetContext: {
    dashboardName: 'ops',
    widgetId: 'widget-3',
    title: 'Hello',
    timeRange: { mode: 'relative', start: 1000, end: 4000, relativeStart: 3000 },
    period: 300,
    isAutoPeriod: true,
    width: 588,
    height: 369,
  },
};

/** The SDK's payload type: the bytes, readable as text. */
function payload(text: string) {
  return Object.assign(new TextEncoder().encode(text), { transformToString: () => text });
}

describe('custom widgets service', () => {
  beforeEach(() => lambdaMock.reset());

  it('should send the parameters at the top level and the widget context the console sends', () => {
    // Act
    const event = buildCustomWidgetEvent(call);

    // Assert
    expect(event).toEqual({
      name: 'orders',
      widgetContext: {
        dashboardName: 'ops',
        widgetId: 'widget-3',
        accountId: '111122223333',
        locale: 'en',
        timezone: { label: 'UTC', offsetISO: '+00:00', offsetInMinutes: 0 },
        period: 300,
        isAutoPeriod: true,
        timeRange: { mode: 'relative', start: 1000, end: 4000, relativeStart: 3000 },
        theme: 'light',
        linkCharts: true,
        title: 'Hello',
        forms: { all: {} },
        params: { name: 'orders' },
        width: 588,
        height: 369,
      },
    });
  });

  it("should send a cwdb-action's form field values as widgetContext.forms.all", () => {
    // Act
    const event = buildCustomWidgetEvent({ ...call, forms: { region: 'us-east-1' } });

    // Assert
    expect(event.widgetContext).toMatchObject({ forms: { all: { region: 'us-east-1' } } });
  });

  it('should keep the widget context when a parameter has the same name', () => {
    const event = buildCustomWidgetEvent({ ...call, params: { widgetContext: 'mine' } });

    expect(event.widgetContext).toMatchObject({ dashboardName: 'ops' });
  });

  it('should invoke the function and read HTML from its answer', async () => {
    // Arrange
    lambdaMock.on(InvokeCommand).resolves({ StatusCode: 200, Payload: payload('"<h1>Hi</h1>"') });

    // Act
    const result = await createCustomWidgetsService(() => new LambdaClient({})).callCustomWidget(
      call,
    );

    // Assert
    expect(result).toEqual({ kind: 'html', content: '<h1>Hi</h1>' });
    const sent = lambdaMock.commandCalls(InvokeCommand)[0]?.args[0].input;
    expect(sent?.FunctionName).toBe(FUNCTION_ARN);
    expect(JSON.parse(new TextDecoder().decode(sent?.Payload as Uint8Array))).toMatchObject({
      name: 'orders',
    });
  });

  it('should read Markdown, other JSON and function errors', () => {
    expect(readCustomWidgetPayload('{"markdown":"# Hi"}', undefined)).toEqual({
      kind: 'markdown',
      content: '# Hi',
    });
    expect(readCustomWidgetPayload('{"count":1}', undefined)).toEqual({
      kind: 'json',
      content: '{\n  "count": 1\n}',
    });
    expect(
      readCustomWidgetPayload('{"errorMessage":"boom","errorType":"Error"}', 'Unhandled'),
    ).toEqual({ kind: 'error', errorType: 'Error', message: 'boom' });
  });
});
