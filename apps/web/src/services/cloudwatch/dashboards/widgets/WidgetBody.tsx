import Box from '@cloudscape-design/components/box';

import type { GraphTimeRange } from '../../time-range/graph-time-range';
import type { DashboardWidget } from '../dashboard-body';
import { CustomWidgetBody } from '../custom/CustomWidgetBody';
import { ExplorerWidgetBody } from '../explorer/ExplorerWidgetBody';
import { AlarmWidgetBody } from './AlarmWidgetBody';
import { chartHeight } from './grid-size';
import { LogWidgetBody } from './LogWidgetBody';
import { MarkdownText } from './MarkdownText';
import { MetricWidgetBody } from './MetricWidgetBody';

export function widgetTitle(widget: DashboardWidget): string {
  switch (widget.kind) {
    case 'metric':
      return widget.title || 'Untitled graph';
    case 'text':
      return 'Text';
    case 'explorer':
    case 'custom':
      return widget.settings.title;
    case 'unsupported':
      return widget.title ?? `${widget.type} widget`;
    default:
      return widget.title;
  }
}

interface WidgetBodyProps {
  widget: DashboardWidget;
  range: GraphTimeRange;
  /** Rows the widget takes, which can differ from widget.height while it is resized. */
  height: number;
}

export function WidgetBody({ widget, range, height }: WidgetBodyProps) {
  switch (widget.kind) {
    case 'metric':
      return (
        <MetricWidgetBody
          settings={widget}
          range={range}
          height={chartHeight(height)}
          ariaLabel={widgetTitle(widget)}
        />
      );
    case 'text':
      return <MarkdownText markdown={widget.markdown} />;
    case 'alarm':
      return <AlarmWidgetBody alarmArns={widget.alarms} />;
    case 'log':
      return <LogWidgetBody query={widget.query} range={range} ariaLabel={widget.title} />;
    case 'explorer':
      return (
        <ExplorerWidgetBody settings={widget.settings} range={range} height={chartHeight(height)} />
      );
    case 'custom':
      return (
        <CustomWidgetBody
          settings={widget.settings}
          range={range}
          widgetId={`widget-${widget.index + 1}`}
          columns={widget.width}
          rows={height}
          height={chartHeight(height)}
        />
      );
    case 'unsupported':
      return (
        <Box color="text-body-secondary">
          {`Playground does not show ${widget.type} widgets. Saving the dashboard keeps it.`}
        </Box>
      );
  }
}
