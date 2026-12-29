import SpaceBetween from '@cloudscape-design/components/space-between';

import { useEvaluationReport } from '../../build-assess-queries';
import { PromptsTable } from './PromptsTable';

/** The prompts of an ended job, one table for each dataset. EvaluationReport shows the errors. */
export function EvaluationPrompts({ jobArn }: { jobArn: string }) {
  const { data: report } = useEvaluationReport(jobArn);
  if (!report || report.results.length === 0) return null;
  return (
    <SpaceBetween size="l">
      {report.results.map((result) => (
        <PromptsTable key={`${result.taskType}/${result.datasetName}`} result={result} />
      ))}
    </SpaceBetween>
  );
}
