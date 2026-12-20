import { NotFoundState } from '../../../components/NotFoundState';
import { metricStreamPaths } from './metric-stream-paths';

export function MetricStreamNotFound({ name }: { name: string }) {
  return (
    <NotFoundState
      title="Metric stream not found"
      message={`The metric stream ${name} does not exist. It may have been deleted.`}
      backHref={metricStreamPaths.list}
      backText="Go to metric streams"
    />
  );
}
