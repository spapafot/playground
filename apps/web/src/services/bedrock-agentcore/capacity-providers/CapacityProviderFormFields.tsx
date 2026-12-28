import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { OptionalLabel } from '../components/OptionalLabel';
import { SubSection } from '../components/SubSection';
import { VpcFields } from '../components/VpcFields';
import { AdvancedSection } from './AdvancedSection';
import {
  type CapacitySectionProps,
  DESCRIPTION_CONSTRAINT,
  NAME_CONSTRAINT,
} from './capacity-form';
import { OPERATING_SYSTEM_LABELS } from './capacity-format';
import type { OperatingSystem } from './capacity-types';
import { InstanceTypesField } from './InstanceTypesField';
import { ServiceAccessSection } from './ServiceAccessSection';
import { StorageSection } from './StorageSection';

interface CapacityProviderFormFieldsProps extends CapacitySectionProps {
  defaultRoleName: string;
}

const OPERATING_SYSTEM_OPTIONS = Object.entries(OPERATING_SYSTEM_LABELS).map(([value, label]) => ({
  value,
  label,
}));

function CapacityProviderDetail({ values, onChange, errors }: CapacitySectionProps) {
  const { operatingSystem } = values;
  return (
    <Container header={<Header variant="h2">Capacity provider detail</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Name"
          description="Enter a unique name for this capacity provider."
          constraintText={NAME_CONSTRAINT}
          errorText={errors?.name}
        >
          <Input value={values.name} onChange={({ detail }) => onChange({ name: detail.value })} />
        </FormField>
        <FormField
          label="Operating system"
          description="Choose the operating system of your EC2 instance. This determines which software and applications are compatible with your environment."
        >
          <Select
            selectedOption={{
              value: operatingSystem,
              label: OPERATING_SYSTEM_LABELS[operatingSystem],
            }}
            options={OPERATING_SYSTEM_OPTIONS}
            onChange={({ detail }) => {
              const chosen = detail.selectedOption.value as OperatingSystem;
              // An instance type runs only one of the two
              if (chosen !== operatingSystem) {
                onChange({ operatingSystem: chosen, instanceTypes: [] });
              }
            }}
          />
        </FormField>
        <InstanceTypesField
          operatingSystem={operatingSystem}
          value={values.instanceTypes}
          errorText={errors?.instanceTypes}
          onChange={(instanceTypes) => onChange({ instanceTypes })}
        />
        <Header
          variant="h3"
          description="Configure network access and security for your EC2 instances."
        >
          Security
        </Header>
        <VpcFields
          values={values.vpc}
          onChange={(vpc) => onChange({ vpc })}
          errors={errors?.vpc ?? null}
          description="Choose a VPC to control network access and security for EC2 instances."
          placeholder="Select a VPC"
        />
        <SubSection header="Additional details" hasError={Boolean(errors?.description)}>
          <FormField
            label={<OptionalLabel>Description</OptionalLabel>}
            constraintText={DESCRIPTION_CONSTRAINT}
            errorText={errors?.description}
          >
            <Textarea
              value={values.description}
              placeholder="Enter description"
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
        </SubSection>
      </SpaceBetween>
    </Container>
  );
}

/** The sections of Create capacity provider, in the order of the console. */
export function CapacityProviderFormFields(props: CapacityProviderFormFieldsProps) {
  const { values, onChange, errors } = props;
  return (
    <SpaceBetween size="l">
      <CapacityProviderDetail {...props} />
      <StorageSection
        volumes={values.volumes}
        errors={errors?.volumes}
        onChange={(volumes) => onChange({ volumes })}
      />
      <ServiceAccessSection {...props} />
      <AdvancedSection values={values} onChange={onChange} errors={errors} />
      <Alert type="info">
        Once created, only the description for this capacity provider can be edited.
      </Alert>
    </SpaceBetween>
  );
}
