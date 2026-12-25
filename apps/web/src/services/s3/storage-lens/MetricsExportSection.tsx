import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { KmsKeyField } from '../../../components/KmsKeyField';
import { BucketSelect } from '../shared/BucketSelect';
import { KEY_ARN_ONLY_DESCRIPTION } from '../shared/EncryptionFields';
import type { SettingsSectionProps } from './DashboardSettingsFields';
import {
  EXPORT_ENCRYPTION_LABELS,
  REPORT_BUCKET_TYPE_LABELS,
  type ReportBucketType,
  type ReportFormValues,
} from './storage-lens-form';
import type { ExportEncryption, ExportFormat } from './storage-lens-types';

interface ReportFieldsProps {
  report: ReportFormValues;
  errors: { bucket?: string; keyArn?: string };
  onChange: (update: Partial<ReportFormValues>) => void;
}

function GeneralPurposeBucketFields({ report, errors, onChange }: ReportFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Output format">
        <RadioGroup
          value={report.format}
          items={[
            { value: 'CSV', label: 'CSV' },
            { value: 'Parquet', label: 'Apache Parquet' },
          ]}
          onChange={({ detail }) => onChange({ format: detail.value as ExportFormat })}
        />
      </FormField>
      <FormField label="Destination bucket" errorText={errors.bucket}>
        <BucketSelect
          value={report.bucket}
          onChange={(bucket) => onChange({ bucket })}
          ariaLabel="Destination bucket"
          invalid={Boolean(errors.bucket)}
        />
      </FormField>
      <FormField
        label={
          <span>
            Destination prefix - <i>optional</i>
          </span>
        }
      >
        <Input
          value={report.prefix}
          onChange={({ detail }) => onChange({ prefix: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

/** One metrics report: its bucket type, the general purpose bucket's settings and encryption. */
export function ReportFields(props: ReportFieldsProps) {
  const { report, errors, onChange } = props;
  return (
    <SpaceBetween size="l">
      <FormField
        label="Bucket type"
        description={
          report.bucketType === 'table'
            ? 'AWS keeps the report in read-only tables of its own aws-s3 table bucket.'
            : report.otherTableExport &&
              'This report also goes to a table bucket. That export stays as it is.'
        }
      >
        <RadioGroup
          value={report.bucketType}
          items={Object.entries(REPORT_BUCKET_TYPE_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
          onChange={({ detail }) => onChange({ bucketType: detail.value as ReportBucketType })}
        />
      </FormField>
      {report.bucketType === 'general' && <GeneralPurposeBucketFields {...props} />}
      <FormField label="Encryption of the export">
        <RadioGroup
          value={report.encryption}
          items={Object.entries(EXPORT_ENCRYPTION_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
          onChange={({ detail }) => onChange({ encryption: detail.value as ExportEncryption })}
        />
      </FormField>
      {report.encryption === 'SSE-KMS' && (
        <KmsKeyField
          value={report.keyArn}
          onChange={(keyArn) => onChange({ keyArn })}
          errorText={errors.keyArn}
          description={KEY_ARN_ONLY_DESCRIPTION}
        />
      )}
    </SpaceBetween>
  );
}

export function MetricsExportSection({ form, errors, onChange }: SettingsSectionProps) {
  const { defaultReport, expandedReport } = form;
  const isAdvanced = form.tier === 'advanced';
  return (
    <Container header={<Header variant="h2">Metrics publishing and export</Header>}>
      <SpaceBetween size="l">
        {isAdvanced && (
          <Checkbox
            checked={form.isCloudWatchPublished}
            description="Publishes the metrics of the dashboard to Amazon CloudWatch."
            onChange={({ detail }) => onChange({ isCloudWatchPublished: detail.checked })}
          >
            CloudWatch publishing
          </Checkbox>
        )}
        <Checkbox
          checked={defaultReport.isEnabled}
          description="Writes the metrics to a bucket every day. Prefixes follow the prefix aggregation settings."
          onChange={({ detail }) =>
            onChange({ defaultReport: { ...defaultReport, isEnabled: detail.checked } })
          }
        >
          Default metrics report
        </Checkbox>
        {defaultReport.isEnabled && (
          <ReportFields
            report={defaultReport}
            errors={{ bucket: errors.exportBucket, keyArn: errors.exportKeyArn }}
            onChange={(update) => onChange({ defaultReport: { ...defaultReport, ...update } })}
          />
        )}
        {isAdvanced && (
          <Checkbox
            checked={expandedReport.isEnabled}
            description="Writes the metrics of every prefix, up to a depth of 50, in the buckets of the dashboard every day."
            onChange={({ detail }) =>
              onChange({ expandedReport: { ...expandedReport, isEnabled: detail.checked } })
            }
          >
            Expanded prefixes metrics report
          </Checkbox>
        )}
        {isAdvanced && expandedReport.isEnabled && (
          <ReportFields
            report={expandedReport}
            errors={{ bucket: errors.expandedBucket, keyArn: errors.expandedKeyArn }}
            onChange={(update) => onChange({ expandedReport: { ...expandedReport, ...update } })}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}
