import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMemo } from 'react';

import { NameAndDescriptionFields } from '../components/NameAndDescriptionFields';
import { ServiceRoleField } from '../components/ServiceRoleField';
import { VpcFields } from '../components/VpcFields';
import {
  type CapacityFormErrors,
  type CapacityFormValues,
  DESCRIPTION_CONSTRAINT,
  MAX_VOLUMES,
  NAME_CONSTRAINT,
  NEW_VOLUME,
  type VolumeDraft,
} from './capacity-form';
import { OPERATING_SYSTEM_LABELS, VOLUME_TYPES } from './capacity-format';
import type { OperatingSystem, VolumeType } from './capacity-types';
import { instanceTypeOptions, useInstanceTypes } from './instance-type-options';

interface CapacityProviderFormFieldsProps {
  values: CapacityFormValues;
  onChange: (changes: Partial<CapacityFormValues>) => void;
  /** Shown once the form was submitted. */
  errors: CapacityFormErrors | null;
  defaultRoleName: string;
}

const VOLUME_TYPE_OPTIONS = VOLUME_TYPES.map((type) => ({ value: type, label: type }));

function optionalLabel(label: string) {
  return (
    <>
      {label} - <i>optional</i>
    </>
  );
}

function InstanceTypesField({ values, onChange, errors }: CapacityProviderFormFieldsProps) {
  const { data, isPending, error } = useInstanceTypes();
  const { instanceTypes, operatingSystem } = values;
  const options = useMemo(
    () => instanceTypeOptions(data ?? [], operatingSystem),
    [data, operatingSystem],
  );

  return (
    <FormField
      label="Allowed instance types"
      description="AgentCore launches only these types."
      constraintText="Choose 1 to 30 types."
      errorText={errors?.instanceTypes}
    >
      <Multiselect
        ariaLabel="Allowed instance types"
        filteringType="auto"
        virtualScroll
        // A duplicated type stays shown when it is not in the list, such as "m5.*"
        selectedOptions={instanceTypes.map(
          (type) => options.find(({ value }) => value === type) ?? { value: type, label: type },
        )}
        options={options}
        statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
        loadingText="Loading instance types"
        errorText="The instance types could not be loaded."
        empty="No instance types found"
        placeholder="Choose instance types"
        deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
        onChange={({ detail }) =>
          onChange({ instanceTypes: detail.selectedOptions.map(({ value }) => value ?? '') })
        }
      />
    </FormField>
  );
}

function NumberField({
  label,
  description,
  constraintText,
  value,
  errorText,
  onChange,
}: {
  label: string;
  description: string;
  constraintText: string;
  value: string;
  errorText: string | null | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <FormField
      label={optionalLabel(label)}
      description={description}
      constraintText={constraintText}
      errorText={errorText}
    >
      <Input
        value={value}
        inputMode="numeric"
        onChange={({ detail }) => onChange(detail.value.trim())}
      />
    </FormField>
  );
}

function VolumesEditor({ values, onChange, errors }: CapacityProviderFormFieldsProps) {
  const { volumes } = values;

  function update(index: number, changes: Partial<VolumeDraft>): void {
    onChange({
      volumes: volumes.map((volume, volumeIndex) =>
        volumeIndex === index ? { ...volume, ...changes } : volume,
      ),
    });
  }

  return (
    <FormField
      label={optionalLabel('Persistent volumes')}
      description="Amazon EBS volumes that agents mount by their name."
      stretch
    >
      <AttributeEditor
        items={volumes}
        addButtonText="Add volume"
        removeButtonText="Remove"
        disableAddButton={volumes.length >= MAX_VOLUMES}
        additionalInfo={`You can add up to ${MAX_VOLUMES - volumes.length} more volumes.`}
        empty="No volumes."
        definition={[
          {
            label: 'Name',
            control: (volume, index) => (
              <Input
                value={volume.name}
                placeholder="data"
                onChange={({ detail }) => update(index, { name: detail.value })}
              />
            ),
            errorText: (_volume, index) => errors?.volumeNames[index],
          },
          {
            label: 'Size (GiB)',
            control: (volume, index) => (
              <Input
                value={volume.size}
                inputMode="numeric"
                placeholder="20"
                onChange={({ detail }) => update(index, { size: detail.value.trim() })}
              />
            ),
            errorText: (_volume, index) => errors?.volumeSizes[index],
          },
          {
            label: 'Volume type',
            control: (volume, index) => (
              <Select
                selectedOption={{ value: volume.type, label: volume.type }}
                options={VOLUME_TYPE_OPTIONS}
                onChange={({ detail }) =>
                  update(index, { type: detail.selectedOption.value as VolumeType })
                }
              />
            ),
          },
        ]}
        onAddButtonClick={() => onChange({ volumes: [...volumes, NEW_VOLUME] })}
        onRemoveButtonClick={({ detail }) =>
          onChange({ volumes: volumes.filter((_volume, index) => index !== detail.itemIndex) })
        }
      />
    </FormField>
  );
}

/** Built without a capture: the containers of Create capacity provider. */
export function CapacityProviderFormFields(props: CapacityProviderFormFieldsProps) {
  const { values, onChange, errors, defaultRoleName } = props;
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Capacity provider details</Header>}>
        <NameAndDescriptionFields
          values={values}
          onChange={onChange}
          errors={errors}
          nameConstraint={NAME_CONSTRAINT}
          descriptionConstraint={DESCRIPTION_CONSTRAINT}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="The role that AgentCore assumes to launch, tag and stop the instances. The emulator checks only that AgentCore can assume it."
          >
            Permissions
          </Header>
        }
      >
        <ServiceRoleField
          value={values.role}
          onChange={(role) => onChange({ role })}
          defaultRoleName={defaultRoleName}
          errorText={errors?.role}
        />
      </Container>
      <Container header={<Header variant="h2">Instances</Header>}>
        <SpaceBetween size="l">
          <FormField label="Operating system">
            <RadioGroup
              ariaLabel="Operating system"
              value={values.operatingSystem}
              items={Object.entries(OPERATING_SYSTEM_LABELS).map(([value, label]) => ({
                value,
                label,
              }))}
              onChange={({ detail }) =>
                // An instance type runs only one of the two
                onChange({
                  operatingSystem: detail.value as OperatingSystem,
                  instanceTypes: [],
                })
              }
            />
          </FormField>
          <InstanceTypesField {...props} />
          <NumberField
            label="Idle instance timeout"
            description="An instance without a busy agent stops after this time."
            constraintText="In seconds, from 60 to 1,209,600. The default is 900."
            value={values.idleInstanceTimeout}
            errorText={errors?.idleInstanceTimeout}
            onChange={(idleInstanceTimeout) => onChange({ idleInstanceTimeout })}
          />
          <NumberField
            label="Maximum lifetime"
            description="An instance stops after this time, also when it is in use."
            constraintText="In seconds, from 60 to 1,209,600. The default is 28,800."
            value={values.maxLifetime}
            errorText={errors?.maxLifetime}
            onChange={(maxLifetime) => onChange({ maxLifetime })}
          />
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Network</Header>}>
        <VpcFields
          values={values.vpc}
          onChange={(vpc) => onChange({ vpc })}
          errors={errors?.vpc ?? null}
          description="The VPC that the instances run in."
        />
      </Container>
      <Container header={<Header variant="h2">Storage</Header>}>
        <SpaceBetween size="l">
          <NumberField
            label="Free space on the root volume"
            description="AgentCore adds the space of the operating system to it."
            constraintText="In GiB, from 1 to 65,536. The default is 8."
            value={values.rootVolumeFreeSpace}
            errorText={errors?.rootVolumeFreeSpace}
            onChange={(rootVolumeFreeSpace) => onChange({ rootVolumeFreeSpace })}
          />
          <VolumesEditor {...props} />
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
