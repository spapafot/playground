import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useEffect } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import { STORAGE_TYPES, storageTypeLabel } from '../create-format';
import type { AuroraStorageType } from '../create-types';
import {
  allocatedStorageConstraint,
  defaultIops,
  defaultThroughput,
  iopsConstraint,
  minimumStorageThreshold,
  showsIops,
  showsThroughput,
  type StorageLimits,
  storageThresholdConstraint,
  throughputConstraint,
} from '../database-form';
import type { FieldProps } from './field-props';

interface StorageFieldsProps extends FieldProps {
  /** The storage types the chosen class offers, in the catalog's order. */
  storageTypes: string[];
  limits: StorageLimits | null;
  /** For Modify: the emulator refuses to turn the autoscaling of a DB instance off. */
  keepsAutoscaling?: boolean;
}

const PREFERRED_STORAGE_TYPE = 'gp3';

function storageTypeOption(storageType: string) {
  return {
    value: storageType,
    label: storageTypeLabel(storageType),
    description: STORAGE_TYPES[storageType]?.description,
  };
}

/** "Storage" of an RDS instance: type, size, IOPS and throughput, and storage autoscaling. */
export function StorageFields({
  form,
  update,
  errors,
  storageTypes,
  limits,
  keepsAutoscaling = false,
}: StorageFieldsProps) {
  const options = storageTypes.map(storageTypeOption);

  useEffect(() => {
    if (storageTypes.length === 0 || storageTypes.includes(form.storageType)) return;
    update({
      storageType: storageTypes.includes(PREFERRED_STORAGE_TYPE)
        ? PREFERRED_STORAGE_TYPE
        : (storageTypes[0] ?? ''),
    });
  }, [storageTypes, form.storageType, update]);

  const iopsVisible = showsIops(form, limits);
  const throughputVisible = showsThroughput(form, limits);

  // A field that appears (io1, io2, or gp3 from 400 GiB) starts at the type's baseline
  useEffect(() => {
    if (iopsVisible && form.iops === '') update({ iops: defaultIops(form.storageType) });
    if (throughputVisible && form.throughput === '') update({ throughput: defaultThroughput() });
  }, [iopsVisible, throughputVisible, form.iops, form.throughput, form.storageType, update]);
  const provisioned = form.storageType === 'io1' || form.storageType === 'io2';
  return (
    <SpaceBetween size="l">
      <FormField
        label="Storage type"
        controlId="rds-storage-type"
        info={<InfoLink topic="Storage type" />}
        description="Provisioned IOPS SSD (io2) storage volumes are now available."
      >
        <Select
          controlId="rds-storage-type"
          options={options}
          selectedOption={options.find((option) => option.value === form.storageType) ?? null}
          onChange={({ detail }) => update({ storageType: detail.selectedOption.value ?? '' })}
        />
      </FormField>
      <FormField
        label="Allocated storage"
        controlId="rds-allocated-storage"
        info={<InfoLink topic="Allocated storage" />}
        constraintText={allocatedStorageConstraint(limits)}
        errorText={errors.allocatedStorage}
        secondaryControl={<span>GiB</span>}
      >
        <Input
          controlId="rds-allocated-storage"
          type="number"
          inputMode="numeric"
          value={form.allocatedStorage}
          invalid={Boolean(errors.allocatedStorage)}
          onChange={({ detail }) => update({ allocatedStorage: detail.value })}
        />
      </FormField>
      {iopsVisible && (
        <FormField
          label="Provisioned IOPS"
          controlId="rds-iops"
          info={<InfoLink topic="Provisioned IOPS" />}
          constraintText={iopsConstraint(limits)}
          errorText={errors.iops}
          secondaryControl={<span>IOPS</span>}
        >
          <Input
            controlId="rds-iops"
            type="number"
            inputMode="numeric"
            value={form.iops}
            invalid={Boolean(errors.iops)}
            onChange={({ detail }) => update({ iops: detail.value })}
          />
        </FormField>
      )}
      {throughputVisible && (
        <FormField
          label="Storage throughput"
          controlId="rds-throughput"
          info={<InfoLink topic="Storage throughput" />}
          constraintText={throughputConstraint(limits)}
          errorText={errors.throughput}
          secondaryControl={<span>MiBps</span>}
        >
          <Input
            controlId="rds-throughput"
            type="number"
            inputMode="numeric"
            value={form.throughput}
            invalid={Boolean(errors.throughput)}
            onChange={({ detail }) => update({ throughput: detail.value })}
          />
        </FormField>
      )}
      {provisioned && (
        <Alert type="info">
          Your actual IOPS might vary from the amount that you provisioned based on your database
          workload and instance type.
        </Alert>
      )}
      {limits?.supportsStorageAutoscaling !== false && (
        <ExpandableSection headerText="Additional storage configuration" defaultExpanded>
          <SpaceBetween size="l">
            <FormField
              label="Storage autoscaling"
              info={<InfoLink topic="Storage autoscaling" />}
              description="Provides dynamic scaling support for your database’s storage based on your application’s needs."
            >
              <Checkbox
                checked={form.storageAutoscaling}
                disabled={keepsAutoscaling}
                description={
                  keepsAutoscaling
                    ? 'The emulator cannot turn storage autoscaling off again.'
                    : 'Enabling this feature will allow the storage to increase after the specified threshold is exceeded.'
                }
                onChange={({ detail }) => update({ storageAutoscaling: detail.checked })}
              >
                Enable storage autoscaling
              </Checkbox>
            </FormField>
            {form.storageAutoscaling && (
              <FormField
                label="Maximum storage threshold"
                controlId="rds-max-storage"
                info={<InfoLink topic="Maximum storage threshold" />}
                description="Charges will apply when your database autoscales to the specified threshold"
                constraintText={storageThresholdConstraint(form.allocatedStorage, limits)}
                errorText={errors.maxAllocatedStorage}
                secondaryControl={<span>GiB</span>}
              >
                <Input
                  controlId="rds-max-storage"
                  type="number"
                  inputMode="numeric"
                  placeholder={String(minimumStorageThreshold(form.allocatedStorage))}
                  value={form.maxAllocatedStorage}
                  invalid={Boolean(errors.maxAllocatedStorage)}
                  onChange={({ detail }) => update({ maxAllocatedStorage: detail.value })}
                />
              </FormField>
            )}
          </SpaceBetween>
        </ExpandableSection>
      )}
    </SpaceBetween>
  );
}

/** "Cluster storage configuration": Aurora I/O-Optimized or Aurora Standard. */
export function ClusterStorageField({ form, update }: FieldProps) {
  return (
    <FormField
      label="Configuration options"
      description="Database instance, storage, and I/O charges vary depending on the configuration."
      stretch
    >
      <Tiles
        ariaLabel="Configuration options"
        value={form.auroraStorageType}
        items={[
          {
            value: 'aurora-iopt1',
            label: 'Aurora I/O-Optimized',
            description:
              'Predictable pricing for all applications. Improved price performance for I/O-intensive applications (I/O costs >25% of total database costs). No additional charges for read/write I/O operations. DB instance and storage prices include I/O usage.',
          },
          {
            value: 'aurora',
            label: 'Aurora Standard',
            description:
              'Cost-effective pricing for many applications with moderate I/O usage (I/O costs less than 25% of total database costs). Pay-per-request I/O charges apply. DB instance and storage prices don’t include I/O usage.',
          },
        ]}
        onChange={({ detail }) => update({ auroraStorageType: detail.value as AuroraStorageType })}
      />
    </FormField>
  );
}
