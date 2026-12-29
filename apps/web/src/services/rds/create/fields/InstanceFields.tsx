import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useEffect } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import { lookupStatusProps } from '../../../ec2/components/network-select-status';
import { isAuroraEngine } from '../../rds-format';
import { useOrderableInstanceClasses } from '../../rds-queries';
import {
  CLASS_FILTERS,
  type ClassFilter,
  classesForFilter,
  classFiltersFor,
  instanceClassOption,
  preferredClass,
} from '../create-format';
import type { Deployment, Scalability, Template } from '../database-form';
import type { FieldProps } from './field-props';

/** Which class filters a template offers (convention: Burstable outside Production). */
function visibleFilters(engine: string, template: Template | null): ClassFilter[] {
  const filters = classFiltersFor(engine);
  if (isAuroraEngine(engine) || template === null) return filters;
  if (template === 'production') return filters.filter((filter) => filter !== 'burstable');
  if (template === 'sandbox') return ['burstable'];
  return filters;
}

interface InstanceClassFieldProps extends FieldProps {
  /** The template that limits the filters on Create; null shows all of them (Modify, restores). */
  template: Template | null;
  label?: string;
}

/**
 * "DB instance class" (RDS) or "Type of provisioned configuration" (Aurora): the class
 * filters and the orderable classes of the chosen version. Mount it only once a version is
 * chosen: without one the catalog query would list every version's classes.
 */
export function InstanceClassField({
  form,
  update,
  errors,
  template,
  label,
}: InstanceClassFieldProps) {
  const classes = useOrderableInstanceClasses(form.engine, form.engineVersion);
  const aurora = isAuroraEngine(form.engine);
  const filters = visibleFilters(form.engine, template).filter(
    (filter) =>
      classesForFilter(classes.data ?? [], filter, form.engine).length > 0 || !classes.data,
  );
  const activeFilter = filters.includes(form.classFilter) ? form.classFilter : filters[0];
  const listed = activeFilter
    ? classesForFilter(classes.data ?? [], activeFilter, form.engine)
    : [];
  const options = listed.map(({ instanceClass }) => instanceClassOption(instanceClass));
  const isListed = listed.some((option) => option.instanceClass === form.instanceClass);
  // The first class is chosen when the list arrives, which can be after a try to send the form
  const classError = form.instanceClass ? undefined : errors.instanceClass;

  useEffect(() => {
    if (!classes.data || !activeFilter) return;
    if (activeFilter !== form.classFilter) {
      update({ classFilter: activeFilter });
      return;
    }
    if (!isListed && listed.length > 0) {
      update({ instanceClass: preferredClass(listed, activeFilter) });
    }
  }, [classes.data, activeFilter, form.classFilter, isListed, listed, update]);

  return (
    <SpaceBetween size="l">
      <FormField
        label={label ?? (aurora ? 'Type of provisioned configuration' : 'DB instance class')}
        info={<InfoLink topic="DB instance class" />}
        description={
          aurora
            ? 'Choose a configuration type that aligns with your workload requirements.'
            : undefined
        }
      >
        <RadioGroup
          ariaLabel="Instance class filter"
          value={activeFilter ?? null}
          items={filters.map((filter) => ({
            value: filter,
            label: CLASS_FILTERS[filter].label,
            description: aurora ? CLASS_FILTERS[filter].description : undefined,
          }))}
          onChange={({ detail }) =>
            update({ classFilter: detail.value as ClassFilter, instanceClass: '' })
          }
        />
      </FormField>
      <FormField label="Instance type" controlId="rds-instance-class" errorText={classError}>
        <Select
          controlId="rds-instance-class"
          filteringType="auto"
          triggerVariant="option"
          options={options}
          invalid={Boolean(classError)}
          placeholder="Choose a DB instance class"
          empty="No instance classes found"
          selectedOption={options.find((option) => option.value === form.instanceClass) ?? null}
          onChange={({ detail }) => update({ instanceClass: detail.selectedOption.value ?? '' })}
          {...lookupStatusProps(classes, 'Loading instance classes')}
        />
      </FormField>
    </SpaceBetween>
  );
}

interface DeploymentFieldProps extends FieldProps {
  /** Create shows the console's deployment tiles; Modify and the others a pair of radios. */
  variant: 'tiles' | 'radio';
}

const STANDBY_ITEMS = [
  {
    value: 'multi-az-instance',
    label: 'Create a standby instance (recommended for production usage)',
  },
  { value: 'single-az', label: 'Do not create a standby instance' },
];

export function DeploymentField({ form, update, variant }: DeploymentFieldProps) {
  if (variant === 'radio') {
    return (
      <FormField label="Multi-AZ deployment" info={<InfoLink topic="Multi-AZ deployment" />}>
        <RadioGroup
          ariaLabel="Multi-AZ deployment"
          value={form.deployment}
          items={STANDBY_ITEMS}
          onChange={({ detail }) => update({ deployment: detail.value as Deployment })}
        />
      </FormField>
    );
  }
  return (
    <FormField
      label="Deployment options"
      info={<InfoLink topic="Deployment options" />}
      description="Choose the deployment option that provides the availability and durability needed for your use case. AWS is committed to a certain level of uptime depending on the deployment option you choose. Learn more in the Amazon RDS service level agreement (SLA)."
      stretch
    >
      <Tiles
        ariaLabel="Deployment options"
        value={form.deployment}
        items={[
          {
            value: 'multi-az-instance',
            label: 'Multi-AZ DB instance deployment (2 instances)',
            description: (
              <>
                Creates a primary DB instance with a non-readable standby instance in a separate
                Availability Zone. This setup provides:
                <Box variant="small" display="block">
                  99.95% uptime
                </Box>
                <Box variant="small" display="block">
                  Redundancy across Availability Zones
                </Box>
              </>
            ),
          },
          {
            value: 'single-az',
            label: 'Single-AZ DB instance deployment (1 instance)',
            description: (
              <>
                Creates a single DB instance without standby instances. This setup provides:
                <Box variant="small" display="block">
                  99.5% uptime
                </Box>
                <Box variant="small" display="block">
                  No data redundancy
                </Box>
              </>
            ),
          },
        ]}
        onChange={({ detail }) => update({ deployment: detail.value as Deployment })}
      />
    </FormField>
  );
}

export function AuroraReplicaField({ form, update }: FieldProps) {
  return (
    <FormField label="Multi-AZ deployment" info={<InfoLink topic="Multi-AZ deployment" />}>
      <RadioGroup
        ariaLabel="Multi-AZ deployment"
        value={form.createAuroraReplica ? 'replica' : 'none'}
        items={[
          {
            value: 'replica',
            label:
              'Create an Aurora Replica or Reader node in a different AZ (recommended for scaled availability)',
            description: 'Creates an Aurora Replica for fast failover and high availability.',
          },
          { value: 'none', label: "Don't create an Aurora Replica" },
        ]}
        onChange={({ detail }) => update({ createAuroraReplica: detail.value === 'replica' })}
      />
    </FormField>
  );
}

/** "Capacity range" of Aurora Serverless v2, in ACUs. */
export function CapacityFields({ form, update, errors }: FieldProps) {
  return (
    <FormField
      label="Capacity range"
      info={<InfoLink topic="Capacity range" />}
      description="Choose a minimum and maximum capacity for your Aurora Serverless v2 instances. 1 ACU provides 2 GiB of memory and corresponding compute and networking."
    >
      <SpaceBetween direction="horizontal" size="l">
        <FormField
          label="Minimum capacity (ACUs)"
          controlId="rds-min-capacity"
          errorText={errors.minCapacity}
        >
          <Input
            controlId="rds-min-capacity"
            type="number"
            inputMode="decimal"
            step={0.5}
            value={form.minCapacity}
            invalid={Boolean(errors.minCapacity)}
            onChange={({ detail }) => update({ minCapacity: detail.value })}
          />
        </FormField>
        <FormField
          label="Maximum capacity (ACUs)"
          controlId="rds-max-capacity"
          errorText={errors.maxCapacity}
        >
          <Input
            controlId="rds-max-capacity"
            type="number"
            inputMode="decimal"
            step={0.5}
            value={form.maxCapacity}
            invalid={Boolean(errors.maxCapacity)}
            onChange={({ detail }) => update({ maxCapacity: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </FormField>
  );
}

/** "Cluster scalability type": Aurora serverless or Provisioned (Limitless is left out). */
export function ScalabilityField({
  form,
  update,
  withLabel = true,
}: FieldProps & { withLabel?: boolean }) {
  return (
    <FormField
      label={withLabel ? 'Cluster scalability type' : undefined}
      info={withLabel ? <InfoLink topic="Cluster scalability type" /> : undefined}
      stretch
    >
      <Tiles
        ariaLabel="Cluster scalability type"
        value={form.scalability}
        items={[
          {
            value: 'serverless',
            label: 'Aurora serverless',
            description:
              'Automated vertical scaling to meet the needs of your most demanding workloads.',
          },
          {
            value: 'provisioned',
            label: 'Provisioned',
            description:
              'Provides a fixed-capacity cluster with dedicated writer and reader instances for predictable compute, memory, and networking resources.',
          },
        ]}
        onChange={({ detail }) => update({ scalability: detail.value as Scalability })}
      />
    </FormField>
  );
}
