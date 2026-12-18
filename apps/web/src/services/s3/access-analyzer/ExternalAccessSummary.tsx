import ExpandableSection from '@cloudscape-design/components/expandable-section';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_REGION } from '../../../config';
import { formatRegion } from '../../../utils/format';
import { accessAnalyzerPaths } from './access-analyzer-paths';
import type { ExternalAccessCounts } from './access-analyzer-text';

/** "External access summary" of the bucket list: the active findings of this Region. */
export function ExternalAccessSummary({ counts }: { counts: ExternalAccessCounts }) {
  return (
    <ExpandableSection
      variant="container"
      headerText="External access summary"
      headerDescription="External access findings help you identify bucket permissions that allow public access or access from other AWS accounts."
    >
      <KeyValuePairs
        columns={3}
        items={[
          {
            label: 'AWS Region',
            value: (
              <RouterLink href={accessAnalyzerPaths.overview}>
                {formatRegion(DEFAULT_REGION)}
              </RouterLink>
            ),
          },
          { label: 'Buckets with public access', value: counts.publicBuckets },
          { label: 'Buckets with cross-account access', value: counts.sharedBuckets },
        ]}
      />
    </ExpandableSection>
  );
}
