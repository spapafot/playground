import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_REGION } from '../../../config';
import { accessAnalyzerPaths } from './access-analyzer-paths';
import { useAccountAnalyzer, useBucketFindings } from './access-analyzer-queries';
import {
  formatAccessLevels,
  formatFindingType,
  selectBucketFindings,
} from './access-analyzer-text';

const FINDINGS_NOTE = 'Access findings are provided by IAM external access analyzers.';

function FindingsState({ bucketName }: { bucketName: string }) {
  const analyzer = useAccountAnalyzer();
  const findings = useBucketFindings({ hasAnalyzer: Boolean(analyzer.data) });

  if (analyzer.error || findings.error) {
    return <StatusIndicator type="error">Failed to load access findings</StatusIndicator>;
  }
  if (analyzer.isPending || (analyzer.data && findings.isPending)) {
    return <StatusIndicator type="loading">Loading access findings</StatusIndicator>;
  }
  const bucketFindings = selectBucketFindings(findings.data ?? [], bucketName);
  if (bucketFindings.length === 0) return <Box variant="span">{FINDINGS_NOTE}</Box>;
  return (
    <SpaceBetween size="xxs">
      {bucketFindings.map((finding) => (
        <StatusIndicator key={finding.id} type="warning">
          {`${formatFindingType(finding)}: ${formatAccessLevels(finding)}`}
        </StatusIndicator>
      ))}
    </SpaceBetween>
  );
}

/**
 * "Access finding" of a bucket's Permissions overview: the open findings of the account's
 * analyzer for this bucket, and the way to the analyzer.
 */
export function BucketAccessFinding({ bucketName }: { bucketName: string }) {
  return (
    <SpaceBetween size="xxs">
      <FindingsState bucketName={bucketName} />
      <RouterLink href={accessAnalyzerPaths.overview}>
        View analyzer for {DEFAULT_REGION}
      </RouterLink>
    </SpaceBetween>
  );
}
