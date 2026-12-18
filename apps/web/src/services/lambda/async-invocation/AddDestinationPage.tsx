import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { EditFunctionForm } from '../components/EditFunctionForm';
import { ResourceArnField } from '../components/ResourceArnField';
import { lambdaPaths } from '../lambda-paths';
import { qualifiedFunctionName, useQualifierParam } from '../qualifier-param';
import { useEventSourceMappings } from '../lambda-queries';
import { resourceName } from '../resource-links';
import {
  usePutDestination,
  type DestinationCondition,
  type DestinationInput,
} from './async-invocation-api';
import { useDestinationForm, type DestinationSource } from './destination-form';

/** SQS triggers have no on-failure destination: the queue's own dead-letter queue does that. */
const STREAM_SOURCE_PATTERN = /^arn:aws:(dynamodb|kinesis|kafka):/;

export function AddDestinationPage() {
  const { name: functionName = '' } = useParams();
  const qualifier = useQualifierParam();
  const mutation = usePutDestination(functionName, qualifier);
  const mappings = useEventSourceMappings(functionName, qualifier);
  const form = useDestinationForm();
  const [isSubmitted, setIsSubmitted] = useState(false);
  const mappingOptions: SelectProps.Option[] = (mappings.data ?? [])
    .filter(({ eventSourceArn }) => STREAM_SOURCE_PATTERN.test(eventSourceArn ?? ''))
    .map(({ uuid, eventSourceArn }) => ({
      value: uuid,
      label: resourceName(eventSourceArn ?? ''),
      description: eventSourceArn ?? undefined,
    }));

  function getInput(): DestinationInput | undefined {
    setIsSubmitted(true);
    if (!form.isMappingValid || !form.isArnValid) return undefined;
    return {
      condition: form.condition,
      eventSourceMappingUuid: form.source === 'mapping' ? form.mappingUuid : null,
      destinationArn: form.destinationArn,
      addRequiredPermissions: form.addRequiredPermissions,
    };
  }

  return (
    <EditFunctionForm
      functionName={functionName}
      title="Add destination"
      backPath={lambdaPaths.configuration(functionName, 'destinations', qualifier)}
      mutation={mutation}
      getInput={getInput}
      successMessage={`The destination ${resourceName(form.destinationArn)} was successfully added to function ${qualifiedFunctionName(functionName, qualifier)}.`}
    >
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Destination configuration" />}>
            Destination configuration
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField label="Source">
            <RadioGroup
              ariaLabel="Source"
              value={form.source}
              onChange={({ detail }) => form.changeSource(detail.value as DestinationSource)}
              items={[
                { value: 'async', label: 'Asynchronous invocation' },
                {
                  value: 'mapping',
                  label: 'Event source mapping invocation',
                  description: 'DynamoDB, Kinesis and MSK triggers',
                },
              ]}
            />
          </FormField>
          {form.source === 'mapping' && (
            <FormField
              label="Event source mapping"
              errorText={
                isSubmitted && !form.isMappingValid ? 'Choose an event source mapping.' : undefined
              }
            >
              <Select
                selectedOption={
                  mappingOptions.find(({ value }) => value === form.mappingUuid) ?? null
                }
                options={mappingOptions}
                placeholder="Choose an event source mapping"
                empty="This function has no stream triggers"
                statusType={mappings.isPending ? 'loading' : 'finished'}
                loadingText="Loading event source mappings"
                ariaLabel="Event source mapping"
                onChange={({ detail }) => form.setMappingUuid(detail.selectedOption.value ?? '')}
              />
            </FormField>
          )}
          <FormField label="Condition">
            <RadioGroup
              ariaLabel="Condition"
              value={form.condition}
              onChange={({ detail }) => form.changeCondition(detail.value as DestinationCondition)}
              items={[
                {
                  value: 'OnFailure',
                  label: 'On failure',
                  description:
                    'Send a record when the event fails all processing attempts or exceeds the maximum age.',
                },
                {
                  value: 'OnSuccess',
                  label: 'On success',
                  description:
                    'Send a record when the function processes an asynchronous invocation.',
                  disabled: form.source === 'mapping',
                },
              ]}
            />
          </FormField>
          <FormField label="Destination type">
            <Select
              selectedOption={form.type}
              options={form.types}
              ariaLabel="Destination type"
              onChange={({ detail }) => form.changeType(detail.selectedOption.value)}
            />
          </FormField>
          <ResourceArnField
            type={form.type.value}
            label="Destination"
            placeholder="Destination ARN"
            value={form.destinationArn}
            onChange={form.setDestinationArn}
            errorText={
              isSubmitted && !form.isArnValid
                ? `Enter an ARN that starts with ${form.type.arnPrefix}`
                : undefined
            }
          />
          <ExpandableSection headerText="Permissions" defaultExpanded>
            <Checkbox
              checked={form.addRequiredPermissions}
              onChange={({ detail }) => form.setAddRequiredPermissions(detail.checked)}
              description="Adds an inline policy for this destination to the function's execution role."
            >
              Add required permissions
            </Checkbox>
          </ExpandableSection>
        </SpaceBetween>
      </Container>
    </EditFunctionForm>
  );
}
