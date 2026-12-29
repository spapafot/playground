import Container from '@cloudscape-design/components/container';
import Divider from '@cloudscape-design/components/divider';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { InfoLink } from '../../../../components/InfoLink';
import { CapacityProviderField } from '../../capacity-providers/CapacityProviderField';
import { OptionalLabel } from '../../components/OptionalLabel';
import type { AgentFormErrors, AgentFormValues, ComputeType } from './agent-form';

interface RuntimeDetailsSectionProps {
  values: AgentFormValues;
  errors: AgentFormErrors | null;
  onChange: (changes: Partial<AgentFormValues>) => void;
  /** An agent keeps its name. */
  hasName: boolean;
}

/** "Runtime details": the name, the platform version, the compute type and the description. */
export function RuntimeDetailsSection({
  values,
  errors,
  onChange,
  hasName,
}: RuntimeDetailsSectionProps) {
  const { platformVersion, computeType } = values;
  return (
    <Container header={<Header variant="h2">Runtime details</Header>}>
      <SpaceBetween size="l">
        {hasName && (
          <FormField
            label="Name"
            constraintText="Valid characters are a-z, A-Z, 0-9 and _ (underscore). The name can have up to 48 characters."
            errorText={errors?.name}
          >
            <Input
              value={values.name}
              placeholder="Enter agent name"
              invalid={Boolean(errors?.name)}
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
        )}
        <FormField label="Runtime platform versions">
          <RadioGroup
            value={platformVersion}
            onChange={({ detail }) => onChange({ platformVersion: detail.value })}
            items={[
              {
                value: 'V1',
                label: 'V1',
                description: 'Your container image is downloaded and installed at session start.',
              },
              {
                value: 'V2',
                label: (
                  <>
                    V2 - <i>recommended</i>
                  </>
                ),
                description: 'Container image is pre-loaded. New sessions start in seconds.',
                disabled: computeType === 'INSTANCES' && platformVersion !== 'V2',
              },
            ]}
          />
        </FormField>
        <FormField label="Compute type" info={<InfoLink topic="Compute type" />}>
          <RadioGroup
            value={computeType}
            onChange={({ detail }) => onChange({ computeType: detail.value as ComputeType })}
            items={[
              {
                value: 'MICRO_VMS',
                label: 'microVMs',
                description:
                  'Fully managed execution where agents start instantly and scale on demand. Each agent runs in an isolated microVM. Ideal for real-time interactions, event-driven tasks, and fast iteration.',
              },
              {
                value: 'INSTANCES',
                label: (
                  <>
                    Instances - <i>new</i>
                  </>
                ),
                description:
                  'AWS-managed EC2 instances for persistent agent workloads. Each agent runs on a dedicated instance with full OS access. Ideal for multi-day sessions, custom environments, and GPU workloads. Not available with runtime platform version V2.',
                disabled: platformVersion === 'V2' && computeType !== 'INSTANCES',
              },
            ]}
          />
        </FormField>
        {computeType === 'INSTANCES' && (
          <CapacityProviderField
            value={values.capacityProviderArn}
            errorText={errors?.capacityProviderArn}
            onChange={(capacityProviderArn) => onChange({ capacityProviderArn })}
          />
        )}
        <Divider />
        <ExpandableSection headerText="Additional details" defaultExpanded>
          <FormField
            label={<OptionalLabel>Description</OptionalLabel>}
            constraintText="Description must be 0 to 4096 characters."
            errorText={errors?.description}
          >
            <Textarea
              value={values.description}
              rows={5}
              placeholder="Enter agent description"
              invalid={Boolean(errors?.description)}
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
        </ExpandableSection>
      </SpaceBetween>
    </Container>
  );
}
