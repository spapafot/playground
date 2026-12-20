import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useParams } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { graphTimeWindow, type GraphTimeRange } from '../../time-range/graph-time-range';
import { MarkdownText } from '../widgets/MarkdownText';
import {
  callCustomWidget,
  customWidgetDocument,
  type CustomWidgetContext,
  type CustomWidgetResult,
  type CustomWidgetSettings,
} from './custom-widget';

/** Query keys: the dashboard's Refresh calls again only the widgets that update on refresh. */
export const customWidgetQueryKeys = {
  refreshed: ['cloudwatch', 'custom-widget', 'refresh'] as const,
  fixed: ['cloudwatch', 'custom-widget', 'fixed'] as const,
};

function timeRangeOf(range: GraphTimeRange): CustomWidgetContext['timeRange'] {
  const window = graphTimeWindow(range);
  const start = window.startTime.getTime();
  const end = window.endTime.getTime();
  return range.kind === 'relative'
    ? { mode: 'relative', start, end, relativeStart: end - start }
    : { mode: 'absolute', start, end };
}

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
 * sandboxed frame that runs no scripts and can't reach the console.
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
        widgetContext: {
          dashboardName,
          widgetId,
          title: settings.title,
          timeRange: timeRangeOf(usedRange),
          period: graphTimeWindow(usedRange).period,
          isAutoPeriod: true,
          width: containerRef.current?.clientWidth ?? 0,
          height,
        },
      }),
    enabled: settings.endpoint !== '',
    retry: false,
  });

  return (
    <div ref={containerRef}>
      <CustomWidgetResultView
        result={result.data}
        error={result.error}
        isPending={result.isPending && settings.endpoint !== ''}
        title={settings.title}
        height={height}
        onRetry={() => void result.refetch()}
      />
      {settings.endpoint === '' && (
        <Box color="text-body-secondary">This widget names no Lambda function.</Box>
      )}
    </div>
  );
}

interface CustomWidgetResultViewProps {
  result: CustomWidgetResult | undefined;
  error: ApiError | null;
  isPending: boolean;
  title: string;
  height: number;
  onRetry: () => void;
}

function CustomWidgetResultView({
  result,
  error,
  isPending,
  title,
  height,
  onRetry,
}: CustomWidgetResultViewProps) {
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
  if (!result) return null;
  switch (result.kind) {
    case 'error':
      return (
        <Alert type="error" header="The function returned an error.">
          {result.errorType ? `${result.errorType}: ${result.message}` : result.message}
        </Alert>
      );
    case 'markdown':
      return <MarkdownText markdown={result.content} />;
    case 'json':
      return <pre className="lc-cw-custom-widget-json">{result.content}</pre>;
    case 'html':
      return (
        <iframe
          className="lc-cw-custom-widget-frame"
          title={title}
          // No scripts, no access to the console's origin, no forms or pop-ups
          sandbox=""
          srcDoc={customWidgetDocument(result.content)}
          style={{ height }}
        />
      );
  }
}
