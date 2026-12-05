import Box from '@cloudscape-design/components/box';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { rdsPaths } from '../rds-paths';
import { capitalize, severityIndicatorType } from './operations-format';
import type { AccountRecommendation } from './operations-types';

const DETAIL_COLUMNS = 3;

export function SeverityIndicator({ severity }: { severity: string | null }) {
  if (!severity) return EMPTY_VALUE;
  return (
    <StatusIndicator type={severityIndicatorType(severity)}>{capitalize(severity)}</StatusIndicator>
  );
}

export function ResourceLink({ recommendation }: { recommendation: AccountRecommendation }) {
  const { resource } = recommendation;
  if (!resource) return recommendation.resourceArn ?? EMPTY_VALUE;
  return (
    <RouterLink href={rdsPaths.database(resource.kind, resource.id)}>{resource.id}</RouterLink>
  );
}

function text(value: string | null): string {
  return value ?? EMPTY_VALUE;
}

/** The split panel's content for one recommendation (built without a capture). */
export function RecommendationDetails({
  recommendation,
}: {
  recommendation: AccountRecommendation;
}) {
  return (
    <KeyValuePairs
      columns={DETAIL_COLUMNS}
      items={[
        { label: 'Severity', value: <SeverityIndicator severity={recommendation.severity} /> },
        { label: 'Status', value: capitalize(recommendation.status) },
        { label: 'Category', value: capitalize(recommendation.category) },
        {
          label: 'Resource identifier',
          value: <ResourceLink recommendation={recommendation} />,
        },
        { label: 'Start time', value: formatDateTime(recommendation.createdTime) },
        { label: 'Last modified', value: formatDateTime(recommendation.updatedTime) },
        { label: 'Detection', value: text(recommendation.detection) },
        { label: 'Reason', value: text(recommendation.reason) },
        { label: 'Recommendation', value: text(recommendation.recommendation) },
        { label: 'Description', value: text(recommendation.description) },
        { label: 'Impact', value: text(recommendation.impact) },
        {
          label: 'Recommended actions',
          value:
            recommendation.recommendedActions.length === 0 ? (
              EMPTY_VALUE
            ) : (
              <SpaceBetween size="xs">
                {recommendation.recommendedActions.map((action, index) => (
                  <div key={`${index}-${action.title ?? ''}`}>
                    <Box variant="strong">{text(action.title)}</Box>
                    <Box>{text(action.description)}</Box>
                  </div>
                ))}
              </SpaceBetween>
            ),
        },
      ]}
    />
  );
}
