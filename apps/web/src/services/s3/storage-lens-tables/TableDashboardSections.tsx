import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { BucketScopeFields } from '../storage-lens/BucketScopeFields';
import type { FormSectionProps } from '../storage-lens/DashboardForm';
import { ReportFields } from '../storage-lens/MetricsExportSection';
import { TABLE_BUCKET_SCOPE } from '../storage-lens/storage-lens-form';
import { useTableBuckets } from '../table-buckets/table-buckets-queries';
import {
  TABLE_METRIC_CATEGORIES,
  TABLE_METRIC_CATEGORY_DESCRIPTIONS,
  TABLE_METRIC_CATEGORY_LABELS,
  type TableDashboardFormErrors,
  type TableDashboardFormValues,
} from './table-dashboard-form';

type SectionProps = FormSectionProps<TableDashboardFormValues, TableDashboardFormErrors>;

function ScopeSection({ form, errors, onChange }: SectionProps) {
  const tableBuckets = useTableBuckets();

  return (
    <Container header={<Header variant="h2">Dashboard scope</Header>}>
      <BucketScopeFields
        wording={TABLE_BUCKET_SCOPE}
        mode={form.scopeMode}
        bucketNames={form.scopeBuckets}
        bucketOptions={tableBuckets}
        errorText={errors.scopeBuckets}
        onModeChange={(scopeMode) => onChange({ scopeMode })}
        onBucketsChange={(scopeBuckets) => onChange({ scopeBuckets })}
      />
    </Container>
  );
}

function MetricsSection({ form, onChange }: SectionProps) {
  return (
    <Container header={<Header variant="h2">Metrics selection</Header>}>
      <FormField
        label="Advanced metric categories"
        description="Every dashboard collects the basic storage metrics."
      >
        <SpaceBetween size="xs">
          {TABLE_METRIC_CATEGORIES.map((category) => (
            <Checkbox
              key={category}
              checked={form.metricCategories.includes(category)}
              description={TABLE_METRIC_CATEGORY_DESCRIPTIONS[category]}
              onChange={({ detail }) =>
                onChange({
                  metricCategories: detail.checked
                    ? [...form.metricCategories, category]
                    : form.metricCategories.filter((item) => item !== category),
                })
              }
            >
              {TABLE_METRIC_CATEGORY_LABELS[category]}
            </Checkbox>
          ))}
        </SpaceBetween>
      </FormField>
    </Container>
  );
}

function ExportSection({ form, errors, onChange }: SectionProps) {
  const { report } = form;
  return (
    <Container header={<Header variant="h2">Metrics publishing and export</Header>}>
      <SpaceBetween size="l">
        <Checkbox
          checked={form.isCloudWatchPublished}
          description="Publishes the metrics of the dashboard to Amazon CloudWatch."
          onChange={({ detail }) => onChange({ isCloudWatchPublished: detail.checked })}
        >
          CloudWatch publishing
        </Checkbox>
        <Checkbox
          checked={report.isEnabled}
          description="Writes the metrics to a bucket every day."
          onChange={({ detail }) => onChange({ report: { ...report, isEnabled: detail.checked } })}
        >
          Metrics export
        </Checkbox>
        {report.isEnabled && (
          <ReportFields
            report={report}
            errors={{ bucket: errors.exportBucket, keyArn: errors.exportKeyArn }}
            onChange={(update) => onChange({ report: { ...report, ...update } })}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

/** The settings of a dashboard for table buckets, after "General". */
export function TableDashboardSections(props: SectionProps) {
  return (
    <SpaceBetween size="l">
      <ScopeSection {...props} />
      <MetricsSection {...props} />
      <ExportSection {...props} />
    </SpaceBetween>
  );
}
