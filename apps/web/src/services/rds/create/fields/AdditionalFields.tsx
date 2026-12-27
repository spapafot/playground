import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import TimeInput from '@cloudscape-design/components/time-input';

import { InfoLink } from '../../../../components/InfoLink';
import { lookupStatusProps } from '../../../ec2/components/network-select-status';
import { isAuroraEngine } from '../../rds-format';
import { DURATION_OPTIONS, WEEK_DAYS } from '../create-format';
import {
  useClusterParameterGroupOptions,
  useOptionGroupOptions,
  useParameterGroupOptions,
} from '../create-queries';
import type { WindowValue } from '../create-rules';
import type { AuroraEncryption } from '../database-form';
import type { FieldProps, ResourceKind, VersionFieldProps } from './field-props';
import { KmsKeySelect } from './SettingsFields';

const MAX_RETENTION_DAYS = 35;
const MAX_PROMOTION_TIER = 15;

export function DatabaseNameField({ form, update, errors }: FieldProps) {
  return (
    <FormField
      label="Initial database name"
      controlId="rds-database-name"
      info={<InfoLink topic="Initial database name" />}
      constraintText="If you do not specify a database name, Amazon RDS does not create a database."
      errorText={errors.databaseName}
    >
      <Input
        controlId="rds-database-name"
        value={form.databaseName}
        invalid={Boolean(errors.databaseName)}
        onChange={({ detail }) => update({ databaseName: detail.value })}
      />
    </FormField>
  );
}

interface GroupSelectProps {
  label: string;
  controlId: string;
  value: string;
  onChange: (value: string) => void;
  groups: { name: string; isDefault: boolean }[];
  lookup: Parameters<typeof lookupStatusProps>[0];
}

/** A group picker where '' stands for the default group, which is listed first. */
function GroupSelect({ label, controlId, value, onChange, groups, lookup }: GroupSelectProps) {
  const options: SelectProps.Option[] = groups.map((group) => ({
    value: group.name,
    label: group.name,
  }));
  const defaultName = groups.find((group) => group.isDefault)?.name ?? groups[0]?.name;
  const selectedName = value || defaultName;
  return (
    <FormField label={label} controlId={controlId} info={<InfoLink topic={label} />}>
      <Select
        controlId={controlId}
        options={options}
        filteringType="auto"
        empty="No groups found"
        // A database that was upgraded can still have a group of its old major version
        selectedOption={
          options.find((option) => option.value === selectedName) ??
          (selectedName ? { value: selectedName, label: selectedName } : null)
        }
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
        {...lookupStatusProps(lookup, 'Loading groups')}
      />
    </FormField>
  );
}

export function ParameterGroupField({ form, update, version }: VersionFieldProps) {
  const groups = useParameterGroupOptions(version?.parameterGroupFamily);
  return (
    <GroupSelect
      label="DB parameter group"
      controlId="rds-parameter-group"
      value={form.parameterGroupName}
      onChange={(value) => update({ parameterGroupName: value })}
      groups={groups.data ?? []}
      lookup={groups}
    />
  );
}

export function ClusterParameterGroupField({ form, update, version }: VersionFieldProps) {
  const groups = useClusterParameterGroupOptions(version?.parameterGroupFamily);
  return (
    <GroupSelect
      label="DB cluster parameter group"
      controlId="rds-cluster-parameter-group"
      value={form.clusterParameterGroupName}
      onChange={(value) => update({ clusterParameterGroupName: value })}
      groups={groups.data ?? []}
      lookup={groups}
    />
  );
}

export function OptionGroupField({ form, update, version }: VersionFieldProps) {
  const groups = useOptionGroupOptions(form.engine, version?.majorVersion);
  return (
    <GroupSelect
      label="Option group"
      controlId="rds-option-group"
      value={form.optionGroupName}
      onChange={(value) => update({ optionGroupName: value })}
      groups={groups.data ?? []}
      lookup={groups}
    />
  );
}

const FAILOVER_OPTIONS: SelectProps.Option[] = [
  { value: '', label: 'No preference' },
  ...Array.from({ length: MAX_PROMOTION_TIER + 1 }, (_value, tier) => ({
    value: String(tier),
    label: `tier-${tier}`,
  })),
];

export function FailoverPriorityField({ form, update }: FieldProps) {
  return (
    <FormField label="Failover priority" controlId="rds-failover-priority">
      <Select
        controlId="rds-failover-priority"
        options={FAILOVER_OPTIONS}
        selectedOption={
          FAILOVER_OPTIONS.find((option) => option.value === form.failoverPriority) ?? null
        }
        onChange={({ detail }) => update({ failoverPriority: detail.selectedOption.value ?? '' })}
      />
    </FormField>
  );
}

interface WindowFieldProps {
  label: string;
  description: string;
  value: WindowValue;
  onChange: (value: WindowValue) => void;
  /** The maintenance window has a start day; the backup window is daily. */
  withDay: boolean;
  errorText?: string;
  idPrefix: string;
}

/** "Choose a window" with its start (UTC) and duration, or "No preference". */
export function WindowField({
  label,
  description,
  value,
  onChange,
  withDay,
  errorText,
  idPrefix,
}: WindowFieldProps) {
  return (
    <FormField
      label={label}
      info={<InfoLink topic={label} />}
      description={description}
      errorText={errorText}
    >
      <SpaceBetween size="s">
        <RadioGroup
          ariaLabel={label}
          value={value.choose ? 'choose' : 'none'}
          items={[
            { value: 'choose', label: 'Choose a window' },
            { value: 'none', label: 'No preference' },
          ]}
          onChange={({ detail }) => onChange({ ...value, choose: detail.value === 'choose' })}
        />
        {value.choose && (
          <SpaceBetween direction="horizontal" size="l">
            {withDay && (
              <FormField label="Start day" controlId={`${idPrefix}-day`}>
                <Select
                  controlId={`${idPrefix}-day`}
                  options={[...WEEK_DAYS]}
                  selectedOption={WEEK_DAYS.find((day) => day.value === value.day) ?? null}
                  onChange={({ detail }) =>
                    onChange({ ...value, day: detail.selectedOption.value ?? 'mon' })
                  }
                />
              </FormField>
            )}
            <FormField label="Start time" controlId={`${idPrefix}-start`} constraintText="UTC">
              <TimeInput
                controlId={`${idPrefix}-start`}
                format="hh:mm"
                placeholder="hh:mm"
                value={value.start}
                onChange={({ detail }) => onChange({ ...value, start: detail.value })}
              />
            </FormField>
            <FormField label="Duration" controlId={`${idPrefix}-duration`}>
              <Select
                controlId={`${idPrefix}-duration`}
                options={[...DURATION_OPTIONS]}
                selectedOption={
                  DURATION_OPTIONS.find((option) => option.value === String(value.durationHours)) ??
                  null
                }
                onChange={({ detail }) =>
                  onChange({ ...value, durationHours: Number(detail.selectedOption.value) })
                }
              />
            </FormField>
          </SpaceBetween>
        )}
      </SpaceBetween>
    </FormField>
  );
}

const RETENTION_DAY_OPTIONS: SelectProps.Option[] = Array.from(
  { length: MAX_RETENTION_DAYS },
  (_value, index) => ({ value: String(index + 1), label: String(index + 1) }),
);

interface BackupFieldsProps extends FieldProps {
  kind: ResourceKind;
  /** Modify of an Aurora cluster: backups cannot be turned off. */
  showEnable?: boolean;
}

/** "Backup": automated backups, retention, window and "Copy tags to snapshots". */
export function BackupFields({ form, update, errors, kind, showEnable }: BackupFieldsProps) {
  const aurora = isAuroraEngine(form.engine);
  const withEnable = showEnable ?? !aurora;
  return (
    <SpaceBetween size="l">
      {withEnable && (
        <Checkbox
          checked={form.backupEnabled}
          description={`Creates a point-in-time snapshot of your ${kind === 'instance' ? 'DB instance' : 'DB cluster'}`}
          onChange={({ detail }) => update({ backupEnabled: detail.checked })}
        >
          Enable automated backup
        </Checkbox>
      )}
      {withEnable && form.engine === 'mysql' && (
        <Box variant="small" color="text-body-secondary">
          Please note that automated backups are currently supported for InnoDB storage engine only.
          If you are using MyISAM, refer to details here.
        </Box>
      )}
      {(form.backupEnabled || !withEnable) && (
        <SpaceBetween size="l">
          <FormField
            label="Backup retention period"
            controlId="rds-backup-retention"
            info={<InfoLink topic="Backup retention period" />}
            description="The number of days (1-35) for which automatic backups are kept."
            secondaryControl={<span>days</span>}
          >
            <Select
              controlId="rds-backup-retention"
              options={RETENTION_DAY_OPTIONS}
              selectedOption={
                RETENTION_DAY_OPTIONS.find(
                  (option) => option.value === String(form.backupRetention),
                ) ?? null
              }
              onChange={({ detail }) =>
                update({ backupRetention: Number(detail.selectedOption.value) })
              }
            />
          </FormField>
          <WindowField
            label="Backup window"
            idPrefix="rds-backup-window"
            description={
              aurora
                ? 'The daily time range (in UTC) during which RDS takes automated backups.'
                : `Select the period for which you want automated backups of the ${kind === 'instance' ? 'DB instance' : 'DB cluster'} to be created by Amazon RDS.`
            }
            value={form.backupWindow}
            onChange={(backupWindow) => update({ backupWindow })}
            withDay={false}
            errorText={errors.backupWindow}
          />
        </SpaceBetween>
      )}
      <FormField
        label="Backup tags"
        info={<InfoLink topic="Backup tags" />}
        description="Copies tags from the source database to the automated backup and snapshots respectively."
      >
        <Checkbox
          checked={form.copyTagsToSnapshot}
          onChange={({ detail }) => update({ copyTagsToSnapshot: detail.checked })}
        >
          Copy tags to snapshots
        </Checkbox>
      </FormField>
    </SpaceBetween>
  );
}

/** RDS: "Enable encryption" with the AWS KMS key. */
export function EncryptionFields({ form, update }: FieldProps) {
  return (
    <SpaceBetween size="l">
      <Checkbox
        checked={form.encryptionEnabled}
        description="Choose to encrypt the given instance. Master key IDs and aliases appear in the list after they have been created using the AWS Key Management Service (KMS) console."
        onChange={({ detail }) => update({ encryptionEnabled: detail.checked })}
      >
        Enable encryption
      </Checkbox>
      {form.encryptionEnabled && (
        <FormField
          label="AWS KMS key"
          controlId="rds-kms-key"
          info={<InfoLink topic="AWS KMS key" />}
        >
          <KmsKeySelect
            controlId="rds-kms-key"
            defaultAlias="aws/rds"
            value={form.kmsKeyId}
            onChange={(value) => update({ kmsKeyId: value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

/** Aurora: "Encryption key" SSE-RDS, SSE-KMS with the AWS managed key, or a customer key. */
export function AuroraEncryptionFields({ form, update, errors }: FieldProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Encryption key" info={<InfoLink topic="Encryption key" />}>
        <RadioGroup
          ariaLabel="Encryption key"
          value={form.auroraEncryption}
          items={[
            { value: 'aws-owned', label: 'AWS owned KMS key (SSE-RDS)' },
            { value: 'aws-managed', label: 'AWS managed KMS key (SSE-KMS)' },
            { value: 'customer-managed', label: 'Customer managed KMS key (SSE-KMS)' },
          ]}
          onChange={({ detail }) => update({ auroraEncryption: detail.value as AuroraEncryption })}
        />
      </FormField>
      {form.auroraEncryption === 'customer-managed' && (
        <FormField
          label="AWS KMS key"
          controlId="rds-kms-key"
          info={<InfoLink topic="AWS KMS key" />}
          constraintText="Example: arn:aws:kms:region:accountID:key/key-id"
          errorText={errors.kmsKeyId}
        >
          <KmsKeySelect
            controlId="rds-kms-key"
            defaultAlias="aws/rds"
            value={form.kmsKeyId}
            invalid={Boolean(errors.kmsKeyId)}
            onChange={(value) => update({ kmsKeyId: value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

interface MaintenanceFieldsProps extends FieldProps {
  showAutoMinorVersionUpgrade?: boolean;
  /** The replica and restore calls take no maintenance window. */
  showWindow?: boolean;
}

export function MaintenanceFields({
  form,
  update,
  errors,
  showAutoMinorVersionUpgrade = true,
  showWindow = true,
}: MaintenanceFieldsProps) {
  return (
    <SpaceBetween size="l">
      {showAutoMinorVersionUpgrade && (
        <FormField
          label="Auto minor version upgrade"
          info={<InfoLink topic="Auto minor version upgrade" />}
        >
          <Checkbox
            checked={form.autoMinorVersionUpgrade}
            description="Enabling auto minor version upgrade will automatically upgrade your database minor version. For limitations and more details, see Automatically upgrading the minor engine version documentation."
            onChange={({ detail }) => update({ autoMinorVersionUpgrade: detail.checked })}
          >
            Enable auto minor version upgrade
          </Checkbox>
        </FormField>
      )}
      {showWindow && (
        <WindowField
          label="Maintenance window"
          idPrefix="rds-maintenance-window"
          description="Select the period you want pending modifications or maintenance applied to the database by Amazon RDS."
          value={form.maintenanceWindow}
          onChange={(maintenanceWindow) => update({ maintenanceWindow })}
          withDay
          errorText={errors.maintenanceWindow}
        />
      )}
    </SpaceBetween>
  );
}

export function DeletionProtectionField({ form, update }: FieldProps) {
  return (
    <Checkbox
      checked={form.deletionProtection}
      description="Protects the database from being deleted accidentally. While this option is enabled, you can’t delete the database."
      onChange={({ detail }) => update({ deletionProtection: detail.checked })}
    >
      Enable deletion protection
    </Checkbox>
  );
}
