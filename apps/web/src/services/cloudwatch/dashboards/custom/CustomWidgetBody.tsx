import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { graphTimeWindow, type GraphTimeRange } from '../../time-range/graph-time-range';
import type { JsonObject } from '../json-values';
import {
  callCustomWidget,
  widgetTimeRange,
  type CustomWidgetContext,
  type CustomWidgetResult,
  type CustomWidgetSettings,
} from './custom-widget';
import { CustomWidgetResultView } from './CustomWidgetResultView';
import { ActionOutcomeView, useWidgetActions, WidgetActionModals } from './widget-actions';
import type { WidgetFormValues } from './widget-html';

/** Query keys: the dashboard's Refresh calls again only the widgets that update on refresh. */
export const customWidgetQueryKeys = {
  refreshed: ['cloudwatch', 'custom-widget', 'refresh'] as const,
  fixed: ['cloudwatch', 'custom-widget', 'fixed'] as const,
};

interface CustomWidgetBodyProps {
  settings: CustomWidgetSettings;
  range: GraphTimeRange;
  /** Sent to the function as the widget's id ("widget-3"). */
  widgetId: string;
  /** Grid cells, so a resize calls the function again when the widget asks for it. */
  columns: number;
  rows: number;
  /** Pixels for the content. */
  height: number;
}

/**
 * A custom widget: the API calls its Lambda function and the answer shows here. HTML goes in a
 * sandboxed frame that runs no scripts and can't reach the console; its cwdb-action elements
 * still work (widget-html.ts).
 */
export function CustomWidgetBody({
  settings,
  range,
  widgetId,
  columns,
  rows,
  height,
}: CustomWidgetBodyProps) {
  const dashboardName = useParams().dashboard ?? '';
  const containerRef = useRef<HTMLDivElement>(null);
  // A widget that ignores time range changes keeps the range it was first drawn with
  const [firstRange] = useState(range);
  const usedRange = settings.updateOn.timeRange ? range : firstRange;
  const prefix = settings.updateOn.refresh
    ? customWidgetQueryKeys.refreshed
    : customWidgetQueryKeys.fixed;
  const widgetContext = (): CustomWidgetContext => ({
    dashboardName,
    widgetId,
    title: settings.title,
    timeRange: widgetTimeRange(usedRange),
    period: graphTimeWindow(usedRange).period,
    isAutoPeriod: true,
    width: containerRef.current?.clientWidth ?? 0,
    height,
  });
  const result = useQuery<CustomWidgetResult, ApiError>({
    queryKey: [
      ...prefix,
      dashboardName,
      widgetId,
      settings,
      usedRange,
      settings.updateOn.resize ? { columns, rows } : null,
    ],
    queryFn: () =>
      callCustomWidget({
        endpoint: settings.endpoint,
        params: settings.params,
        widgetContext: widgetContext(),
      }),
    enabled: settings.endpoint !== '',
    retry: false,
  });
  // A cwdb-action's call gets the widget's context with the action's parameters
  const actions = useWidgetActions(
    (endpoint: string, params: JsonObject, forms: WidgetFormValues) =>
      callCustomWidget({ endpoint, params, forms, widgetContext: widgetContext() }),
    result.dataUpdatedAt,
  );

  return (
    <div ref={containerRef}>
      {actions.widgetOutcome !== null ? (
        <ActionOutcomeView
          outcome={actions.widgetOutcome}
          title={settings.title}
          height={height}
          onAction={actions.onAction}
        />
      ) : (
        <CustomWidgetState
          result={result.data}
          error={result.error}
          isPending={result.isPending && settings.endpoint !== ''}
          onRetry={() => void result.refetch()}
        >
          {(data) => (
            <CustomWidgetResultView
              result={data}
              title={settings.title}
              height={height}
              onAction={actions.onAction}
            />
          )}
        </CustomWidgetState>
      )}
      {settings.endpoint === '' && (
        <Box color="text-body-secondary">This widget names no Lambda function.</Box>
      )}
      <WidgetActionModals title={settings.title} actions={actions} />
    </div>
  );
}

interface CustomWidgetStateProps {
  result: CustomWidgetResult | undefined;
  error: ApiError | null;
  isPending: boolean;
  onRetry: () => void;
  children: (result: CustomWidgetResult) => ReactNode;
}

/** The call's failure or progress, or what the function answered. */
function CustomWidgetState({
  result,
  error,
  isPending,
  onRetry,
  children,
}: CustomWidgetStateProps) {
  if (error) {
    return (
      <Alert
        type="error"
        header="The widget's function could not be called."
        action={<Button onClick={onRetry}>Retry</Button>}
      >
        {error.message}
      </Alert>
    );
  }
  if (isPending) return <StatusIndicator type="loading">Calling the function</StatusIndicator>;
  return result ? children(result) : null;
}
