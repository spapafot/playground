import type { MetricDataQuery } from '../../metrics/metrics-types';
import { useMetricQueries } from '../../metrics/metrics-queries';
import { relativeRange } from '../../time-range/graph-time-range';
import { mathGraphQueries } from './alarm-evaluation-model';
import { isQueryAlarm, toGraphedMetric, type AlarmWizardValues } from './create-alarm-model';

/** The window the Metric container's preview opens with. */
export const PREVIEW_RANGE = relativeRange('3h');
const HTTP_BAD_REQUEST = 400;
/** Playground's own check, which refuses more than the expression, such as a statistic. */
const OWN_CHECK_CODE = 'VALIDATION_ERROR';
const NO_QUERIES: MetricDataQuery[] = [];

/** The queries that graph a math alarm's expression, or undefined without math or a metric. */
export function mathPreviewQueries(values: AlarmWizardValues): MetricDataQuery[] | undefined {
  const math = isQueryAlarm(values) ? null : values.evaluation.math;
  const graphedMetric = toGraphedMetric(values);
  if (!math || !graphedMetric || !values.metric) return undefined;
  return mathGraphQueries(
    {
      expression: math.expression,
      label: math.label,
      metrics: [
        { id: math.mainMetricId, ...values.metric, statistic: graphedMetric.stat },
        ...math.otherMetrics,
      ],
    },
    values.period,
  );
}

/**
 * The emulator's refusal of the math expression ("Error in expression 'e1': Invalid syntax"),
 * from the same request as the preview graph, or null. The wizard shows it on the expression
 * and stays on the step, as PutMetricAlarm would refuse the expression at the end.
 */
export function useMathPreviewError(values: AlarmWizardValues): string | null {
  const queries = mathPreviewQueries(values) ?? NO_QUERIES;
  const preview = useMetricQueries(PREVIEW_RANGE, queries);
  if (queries.length === 0 || preview.error?.status !== HTTP_BAD_REQUEST) return null;
  return preview.error.code === OWN_CHECK_CODE ? null : preview.error.message;
}
