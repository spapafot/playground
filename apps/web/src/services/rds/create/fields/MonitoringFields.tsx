import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { isAuroraEngine } from '../../rds-format';
import { InfoLink } from '../../../../components/InfoLink';
import { logExportLabel, RETENTION_OPTIONS, sortedLogTypes } from '../create-format';
import type { MonitoringMode } from '../database-form';
import type { FieldProps, VersionFieldProps } from './field-props';
import { KmsKeySelect } from './SettingsFields';

function Bullets({ lines }: { lines: string[] }) {
  return (
    <>
      {lines.map((line) => (
        <Box key={line} variant="small" display="block">
          {line}
        </Box>
      ))}
    </>
  );
}

interface MonitoringFieldsProps extends FieldProps {
  /** The KMS key of Performance Insights can be set only when the database is created. */
  showKmsKey?: boolean;
}

/** "Monitoring": the Database Insights mode, detailed metrics, retention and their KMS key. */
export function MonitoringFields({ form, update, showKmsKey = true }: MonitoringFieldsProps) {
  const advanced = form.monitoringMode === 'advanced';
  const collecting = advanced || form.performanceInsights;
  return (
    <SpaceBetween size="l">
      <Tiles
        ariaLabel="Database Insights mode"
        value={form.monitoringMode}
        items={[
          {
            value: 'advanced',
            label: 'Database Insights - Advanced',
            description: (
              <Bullets
                lines={[
                  'Fleet-level monitoring',
                  'Integration with CloudWatch Application Signals',
                  'Detailed database and per-query metrics (extended retention at no additional charge)',
                ]}
              />
            ),
          },
          {
            value: 'standard',
            label: 'Database Insights - Standard',
            description: (
              <Bullets
                lines={[
                  'Detailed database and per-query metrics (free for 7 days of retention)',
                  'Option to retain detailed metrics up to 24 months for an additional charge',
                ]}
              />
            ),
          },
        ]}
        onChange={({ detail }) => update({ monitoringMode: detail.value as MonitoringMode })}
      />
      {advanced ? (
        <Checkbox
          checked
          disabled
          description="Collecting detailed per-query and database counter metrics is included with Advanced mode and can't be turned off."
        >
          Collect detailed database and per-query metrics
        </Checkbox>
      ) : (
        <Checkbox
          checked={form.performanceInsights}
          description="By collecting detailed per-query and database counter metrics, you can visualize the database load on your Amazon RDS DB instance and filter the load by waits, SQL statements, hosts, or users."
          onChange={({ detail }) => update({ performanceInsights: detail.checked })}
        >
          Enable collecting detailed per-query and database counter metrics
        </Checkbox>
      )}
      {collecting && (
        <FormField
          label="Retention period"
          controlId="rds-pi-retention"
          info={<InfoLink topic="Retention period" />}
        >
          {advanced ? (
            <Input controlId="rds-pi-retention" value="15 months" readOnly />
          ) : (
            <Select
              controlId="rds-pi-retention"
              options={[...RETENTION_OPTIONS]}
              selectedOption={
                RETENTION_OPTIONS.find((option) => option.value === String(form.piRetention)) ??
                null
              }
              onChange={({ detail }) =>
                update({ piRetention: Number(detail.selectedOption.value) })
              }
            />
          )}
        </FormField>
      )}
      {collecting && showKmsKey && (
        <SpaceBetween size="l">
          <FormField
            label="AWS KMS key"
            controlId="rds-pi-kms-key"
            info={<InfoLink topic="AWS KMS key" />}
          >
            <KmsKeySelect
              controlId="rds-pi-kms-key"
              defaultAlias="aws/rds"
              value={form.piKmsKeyId}
              onChange={(value) => update({ piKmsKeyId: value })}
            />
          </FormField>
          <Alert type="info">
            You can&apos;t change the KMS key after you create your database.
          </Alert>
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}

export function monitoringDescription(engine: string): string {
  return isAuroraEngine(engine)
    ? 'Choose monitoring tools for this database. CloudWatch Database Insights provides a combined view of detailed per-query and database counter metrics and Enhanced Monitoring for your fleet of databases.'
    : 'Choose the monitoring configuration for this database. The Standard mode of Database Insights offers seven days of retention for detailed database metrics at no additional charge. The Advanced mode offers fleet-level monitoring and premium features, including the long-term retention of database metrics. Database Insights pricing is separate from RDS monthly estimates. See Amazon CloudWatch pricing.';
}

/** "Log exports": one checkbox per log type the chosen version exports. */
export function LogExportsField({ form, update, version }: VersionFieldProps) {
  const logTypes = sortedLogTypes(version?.exportableLogTypes ?? []);
  if (logTypes.length === 0) return null;
  const toggle = (logType: string, checked: boolean) =>
    update({
      logExports: checked
        ? [...form.logExports.filter((type) => type !== logType), logType]
        : form.logExports.filter((type) => type !== logType),
    });
  return (
    <SpaceBetween size="l">
      <FormField
        label="Log exports"
        description="Select the log types to publish to Amazon CloudWatch Logs"
      >
        <SpaceBetween size="xxs">
          {logTypes.map((logType) => (
            <Checkbox
              key={logType}
              checked={form.logExports.includes(logType)}
              onChange={({ detail }) => toggle(logType, detail.checked)}
            >
              {logExportLabel(logType)}
            </Checkbox>
          ))}
        </SpaceBetween>
      </FormField>
      <FormField
        label="IAM role"
        controlId="rds-logs-role"
        description="The following service-linked role is used for publishing logs to CloudWatch Logs."
      >
        <Input controlId="rds-logs-role" value="RDS service-linked role" readOnly />
      </FormField>
    </SpaceBetween>
  );
}
