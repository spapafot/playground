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
import { EXPORT_ENCRYPTION_LABELS } from './storage-lens-form';
import type { ExportEncryption, ExportFormat } from './storage-lens-types';

function ExportFields({ form, errors, onChange }: SettingsSectionProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Output format">
        <RadioGroup
          value={form.exportFormat}
          items={[
            { value: 'CSV', label: 'CSV' },
            { value: 'Parquet', label: 'Apache Parquet' },
          ]}
          onChange={({ detail }) => onChange({ exportFormat: detail.value as ExportFormat })}
        />
      </FormField>
      <FormField label="Destination bucket" errorText={errors.exportBucket}>
        <BucketSelect
          value={form.exportBucket}
          onChange={(exportBucket) => onChange({ exportBucket })}
          ariaLabel="Destination bucket"
          invalid={Boolean(errors.exportBucket)}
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
          value={form.exportPrefix}
          onChange={({ detail }) => onChange({ exportPrefix: detail.value })}
        />
      </FormField>
      <FormField label="Encryption of the export">
        <RadioGroup
          value={form.exportEncryption}
          items={Object.entries(EXPORT_ENCRYPTION_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
          onChange={({ detail }) =>
            onChange({ exportEncryption: detail.value as ExportEncryption })
          }
        />
      </FormField>
      {form.exportEncryption === 'SSE-KMS' && (
        <KmsKeyField
          value={form.exportKeyArn}
          onChange={(exportKeyArn) => onChange({ exportKeyArn })}
          errorText={errors.exportKeyArn}
          description={KEY_ARN_ONLY_DESCRIPTION}
        />
      )}
    </SpaceBetween>
  );
}

export function MetricsExportSection(props: SettingsSectionProps) {
  const { form, onChange } = props;
  return (
    <Container header={<Header variant="h2">Metrics publishing and export</Header>}>
      <SpaceBetween size="l">
        {form.tier === 'advanced' && (
          <Checkbox
            checked={form.isCloudWatchPublished}
            description="Publishes the metrics of the dashboard to Amazon CloudWatch."
            onChange={({ detail }) => onChange({ isCloudWatchPublished: detail.checked })}
          >
            CloudWatch publishing
          </Checkbox>
        )}
        <Checkbox
          checked={form.hasExport}
          description="Writes the metrics to a general purpose bucket every day."
          onChange={({ detail }) => onChange({ hasExport: detail.checked })}
        >
          Default metrics report
        </Checkbox>
        {form.hasExport && <ExportFields {...props} />}
      </SpaceBetween>
    </Container>
  );
}
