import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import type { CSSProperties } from 'react';

import { MetricChart } from '../../../components/MetricChart';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import { useMetricData } from '../metrics/metrics-queries';
import type { DashboardWidget, MetricWidget, TextWidget, WidgetPosition } from './dashboard-body';

import './dashboards.css';

/** Height of one dashboard grid row; CloudWatch widgets are 6 rows tall by default. */
const ROW_HEIGHT_PX = 36;
const ROW_GAP_PX = 8;
/** Widget header, legend and padding around the chart. */
const WIDGET_CHROME_PX = 160;
const MIN_CHART_HEIGHT_PX = 80;
const HEADING_PATTERN = /^(#{1,6})\s+(.*)$/;

function gridStyle(position: WidgetPosition): CSSProperties {
  return {
    gridColumn: `${position.x + 1} / span ${position.width}`,
    gridRow: `${position.y + 1} / span ${position.height}`,
  };
}

function chartHeight(rows: number): number {
  const widgetHeight = rows * ROW_HEIGHT_PX + (rows - 1) * ROW_GAP_PX;
  return Math.max(MIN_CHART_HEIGHT_PX, widgetHeight - WIDGET_CHROME_PX);
}

function MetricWidgetView({ widget, range }: { widget: MetricWidget; range: MetricTimeRangeId }) {
  const metricData = useMetricData(range, widget.metrics);
  const fallbackWindow = metricTimeWindow(range);
  const series = (metricData.data?.series ?? []).map((metricSeries, index) => ({
    ...metricSeries,
    label: widget.labels[index] ?? metricSeries.label,
  }));

  return (
    <Container fitHeight header={<Header variant="h3">{widget.title || 'Untitled graph'}</Header>}>
      {widget.metrics.length === 0 ? (
        <Box color="text-body-secondary">This widget graphs no metrics Playground can show.</Box>
      ) : (
        <MetricChart
          series={series}
          startTime={metricData.data?.startTime ?? fallbackWindow.startTime}
          endTime={metricData.data?.endTime ?? fallbackWindow.endTime}
          status={metricData.isError ? 'error' : metricData.isPending ? 'loading' : 'finished'}
          errorText={metricData.error?.message}
          onRecoveryClick={() => void metricData.refetch()}
          ariaLabel={widget.title || 'Metric widget'}
          thresholds={widget.thresholds}
          height={chartHeight(widget.height)}
        />
      )}
    </Container>
  );
}

/** A small Markdown subset: headings and paragraphs, which is what most text widgets hold. */
function TextWidgetView({ widget }: { widget: TextWidget }) {
  const blocks = widget.markdown.split(/\n\s*\n/).filter((block) => block.trim() !== '');
  return (
    <Container fitHeight>
      {blocks.map((block, index) => {
        const heading = HEADING_PATTERN.exec(block.trim());
        const key = `${index}-${block.slice(0, 20)}`;
        return heading ? (
          <Box key={key} variant={heading[1] === '#' ? 'h2' : 'h3'}>
            {heading[2]}
          </Box>
        ) : (
          <Box key={key} variant="p">
            {block}
          </Box>
        );
      })}
    </Container>
  );
}

interface DashboardGridProps {
  widgets: readonly DashboardWidget[];
  range: MetricTimeRangeId;
}

/** A read-only view of the dashboard's 24-column grid, each widget at its x, y, width, height. */
export function DashboardGrid({ widgets, range }: DashboardGridProps) {
  return (
    <div className="lc-cw-dashboard-grid" role="list" aria-label="Dashboard widgets">
      {widgets.map((widget) => (
        <div
          key={widget.index}
          role="listitem"
          className="lc-cw-dashboard-cell"
          style={gridStyle(widget)}
        >
          {widget.kind === 'metric' && <MetricWidgetView widget={widget} range={range} />}
          {widget.kind === 'text' && <TextWidgetView widget={widget} />}
          {widget.kind === 'unsupported' && (
            <Container
              fitHeight
              header={widget.title ? <Header variant="h3">{widget.title}</Header> : undefined}
            >
              <Box color="text-body-secondary">
                {`Playground does not show ${widget.type} widgets. Saving the dashboard keeps it.`}
              </Box>
            </Container>
          )}
        </div>
      ))}
    </div>
  );
}
