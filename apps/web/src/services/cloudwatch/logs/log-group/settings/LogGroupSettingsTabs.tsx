import type { TabsProps } from '@cloudscape-design/components/tabs';

import { AnomalyDetectionTab } from './AnomalyDetectionTab';
import { ContributorInsightsTab } from './ContributorInsightsTab';
import { DataProtectionTab } from './DataProtectionTab';
import { FieldIndexesTab } from './FieldIndexesTab';
import { MetricFiltersTab } from './MetricFiltersTab';
import { SubscriptionFiltersTab } from './SubscriptionFiltersTab';
import { TransformerTab } from './TransformerTab';

/** The log group page's settings tabs, after Log streams and Tags, in the console's order. */
export function logGroupSettingsTabs(logGroupName: string): TabsProps.Tab[] {
  return [
    {
      id: 'data-protection',
      label: 'Data protection',
      content: <DataProtectionTab logGroupName={logGroupName} />,
    },
    {
      id: 'anomaly-detection',
      label: 'Anomaly detection',
      content: <AnomalyDetectionTab logGroupName={logGroupName} />,
    },
    {
      id: 'metric-filters',
      label: 'Metric filters',
      content: <MetricFiltersTab logGroupName={logGroupName} />,
    },
    {
      id: 'subscription-filters',
      label: 'Subscription filters',
      content: <SubscriptionFiltersTab logGroupName={logGroupName} />,
    },
    {
      id: 'contributor-insights',
      label: 'Contributor Insights',
      content: <ContributorInsightsTab logGroupName={logGroupName} />,
    },
    {
      id: 'field-indexes',
      label: 'Field indexes',
      content: <FieldIndexesTab logGroupName={logGroupName} />,
    },
    {
      id: 'transformer',
      label: 'Transformer',
      content: <TransformerTab logGroupName={logGroupName} />,
    },
  ];
}
