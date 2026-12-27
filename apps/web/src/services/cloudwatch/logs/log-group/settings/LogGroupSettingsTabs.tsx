import type { TabsProps } from '@cloudscape-design/components/tabs';
import type { ReactNode } from 'react';

import { EmptyState } from '../../../../../components/EmptyState';
import { formatLogClass } from '../../logs-format';
import { AnomalyDetectionTab } from './AnomalyDetectionTab';
import { ContributorInsightsTab } from './ContributorInsightsTab';
import { DataProtectionTab } from './DataProtectionTab';
import { FieldIndexesTab } from './FieldIndexesTab';
import { MetricFiltersTab } from './MetricFiltersTab';
import { SubscriptionFiltersTab } from './SubscriptionFiltersTab';
import { TransformerTab } from './TransformerTab';

const STANDARD_LOG_CLASS = 'STANDARD';

/** The log group page's settings tabs, after Log streams and Tags, in the console's order. */
export function logGroupSettingsTabs(logGroupName: string, logGroupClass: string): TabsProps.Tab[] {
  /** CloudWatch Logs refuses to read or save these settings for the other log classes. */
  function standardClassTab(id: string, label: string, content: ReactNode): TabsProps.Tab {
    if (logGroupClass === STANDARD_LOG_CLASS) return { id, label, content };
    return {
      id,
      label,
      content: (
        <EmptyState
          title={`${label} not available`}
          description={
            'Only log groups of the Standard log class have this setting. The log class of this ' +
            `log group is ${formatLogClass(logGroupClass)}.`
          }
        />
      ),
    };
  }

  return [
    standardClassTab(
      'data-protection',
      'Data protection',
      <DataProtectionTab logGroupName={logGroupName} />,
    ),
    standardClassTab(
      'anomaly-detection',
      'Anomaly detection',
      <AnomalyDetectionTab logGroupName={logGroupName} />,
    ),
    standardClassTab(
      'metric-filters',
      'Metric filters',
      <MetricFiltersTab logGroupName={logGroupName} />,
    ),
    standardClassTab(
      'subscription-filters',
      'Subscription filters',
      <SubscriptionFiltersTab logGroupName={logGroupName} />,
    ),
    {
      id: 'contributor-insights',
      label: 'Contributor Insights',
      content: <ContributorInsightsTab logGroupName={logGroupName} />,
    },
    standardClassTab(
      'field-indexes',
      'Field indexes',
      <FieldIndexesTab logGroupName={logGroupName} />,
    ),
    standardClassTab('transformer', 'Transformer', <TransformerTab logGroupName={logGroupName} />),
  ];
}
