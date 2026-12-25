import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { snsPaths } from '../../sns/sns-paths';
import type {
  EventSubscriptionFormErrors,
  EventSubscriptionFormState,
} from './event-subscription-form';
import { sourceTypeNames } from './operations-format';
import { useSnsTopics, useSourceTypes, useSubscriptionSources } from './operations-queries';
import type { SubscriptionSourceType } from './operations-types';

const ALL = 'all';
const SPECIFIC = 'specific';

interface EventSubscriptionFormProps {
  state: EventSubscriptionFormState;
  /** Errors appear only after a submit. */
  errors: EventSubscriptionFormErrors;
  /** The name can't change once the subscription exists. */
  isNameReadOnly: boolean;
  onChange: (patch: Partial<EventSubscriptionFormState>) => void;
}

function toOptions(values: readonly string[]): MultiselectProps.Option[] {
  return values.map((value) => ({ value, label: value }));
}

/** The chosen values first kept as options, so a source that is gone can still be removed. */
function withSelected(values: readonly string[], selected: readonly string[]): string[] {
  return [...values, ...selected.filter((value) => !values.includes(value))];
}

function DetailsSection({ state, errors, isNameReadOnly, onChange }: EventSubscriptionFormProps) {
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Name"
          description="Name of the Subscription."
          constraintText="The name must be less than 255 characters."
          errorText={errors.name}
          controlId="rds-subscription-name"
        >
          <Input
            controlId="rds-subscription-name"
            value={state.name}
            readOnly={isNameReadOnly}
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
        <FormField label="Enabled">
          <Checkbox
            checked={state.enabled}
            onChange={({ detail }) => onChange({ enabled: detail.checked })}
          >
            Enable subscription
          </Checkbox>
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

function TargetSection({ state, errors, onChange }: EventSubscriptionFormProps) {
  const topics = useSnsTopics();
  const options: SelectProps.Option[] = withSelected(
    (topics.data ?? []).map((topic) => topic.arn),
    state.snsTopicArn ? [state.snsTopicArn] : [],
  ).map((arn) => ({ value: arn, label: arn }));
  return (
    <Container header={<Header variant="h2">Target</Header>}>
      <FormField
        label="ARN"
        description="Choose an existing Amazon SNS topic."
        constraintText={
          <>
            The topics come from Amazon SNS.{' '}
            <Link href={snsPaths.createTopic} external variant="primary" fontSize="body-s">
              Create topic
            </Link>
          </>
        }
        errorText={errors.snsTopicArn}
        controlId="rds-subscription-topic"
      >
        <Select
          controlId="rds-subscription-topic"
          options={options}
          selectedOption={options.find((option) => option.value === state.snsTopicArn) ?? null}
          placeholder="Choose an ARN"
          filteringType="auto"
          empty="No topics"
          onChange={({ detail }) => onChange({ snsTopicArn: detail.selectedOption.value ?? '' })}
          {...lookupStatusProps(topics, 'Loading topics')}
        />
      </FormField>
    </Container>
  );
}

interface ScopeFieldsProps extends EventSubscriptionFormProps {
  sourceType: SubscriptionSourceType;
  categories: readonly string[];
}

function SourceScopeFields({ state, errors, onChange, sourceType, categories }: ScopeFieldsProps) {
  const sources = useSubscriptionSources(sourceType);
  const names = sourceTypeNames(sourceType);
  const sourceOptions = toOptions(withSelected(sources.data ?? [], state.sourceIds));
  const categoryOptions = toOptions(withSelected(categories, state.eventCategories));
  return (
    <SpaceBetween size="l">
      <FormField label={`${names.label} to include`}>
        <RadioGroup
          value={state.allSources ? ALL : SPECIFIC}
          onChange={({ detail }) => onChange({ allSources: detail.value === ALL })}
          items={[
            { value: ALL, label: `All ${names.noun}` },
            { value: SPECIFIC, label: `Select specific ${names.noun}` },
          ]}
        />
      </FormField>
      {!state.allSources && (
        <FormField label={`Specific ${names.noun}`} errorText={errors.sourceIds}>
          <Multiselect
            options={sourceOptions}
            selectedOptions={sourceOptions.filter((option) =>
              state.sourceIds.includes(option.value ?? ''),
            )}
            placeholder={`Select ${names.noun}`}
            deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
            filteringType="auto"
            empty={`No ${names.noun}`}
            onChange={({ detail }) =>
              onChange({ sourceIds: detail.selectedOptions.map((option) => option.value ?? '') })
            }
            {...lookupStatusProps(sources, `Loading ${names.noun}`)}
          />
        </FormField>
      )}
      <FormField label="Event categories to include">
        <RadioGroup
          value={state.allCategories ? ALL : SPECIFIC}
          onChange={({ detail }) => onChange({ allCategories: detail.value === ALL })}
          items={[
            { value: ALL, label: 'All event categories' },
            { value: SPECIFIC, label: 'Select specific event categories' },
          ]}
        />
      </FormField>
      {!state.allCategories && (
        <FormField label="Specific event categories" errorText={errors.eventCategories}>
          <Multiselect
            options={categoryOptions}
            selectedOptions={categoryOptions.filter((option) =>
              state.eventCategories.includes(option.value ?? ''),
            )}
            placeholder="Select event categories"
            deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
            empty="No event categories"
            onChange={({ detail }) =>
              onChange({
                eventCategories: detail.selectedOptions.map((option) => option.value ?? ''),
              })
            }
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

function SourceSection(props: EventSubscriptionFormProps) {
  const { state, errors, onChange } = props;
  const sourceTypes = useSourceTypes();
  const options: SelectProps.Option[] = (sourceTypes.data ?? []).map((entry) => ({
    value: entry.sourceType,
    label: sourceTypeNames(entry.sourceType).label,
  }));
  const chosen = sourceTypes.data?.find((entry) => entry.sourceType === state.sourceType);
  return (
    <Container header={<Header variant="h2">Source</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Source type"
          description="Source type of resource this subscription will consume events from."
          errorText={errors.sourceType}
          controlId="rds-subscription-source-type"
        >
          <Select
            controlId="rds-subscription-source-type"
            options={options}
            selectedOption={options.find((option) => option.value === state.sourceType) ?? null}
            placeholder="Choose a source type"
            onChange={({ detail }) => {
              const value = sourceTypes.data?.find(
                (entry) => entry.sourceType === detail.selectedOption.value,
              )?.sourceType;
              if (value) onChange({ sourceType: value });
            }}
            {...lookupStatusProps(sourceTypes, 'Loading source types')}
          />
        </FormField>
        {chosen && (
          <SourceScopeFields
            {...props}
            sourceType={chosen.sourceType}
            categories={chosen.categories}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

/**
 * The create and edit form's containers (built without a capture, docs/screens/rds-operations.md
 * "Create event subscription"). "New email topic" is left out: the emulator's subscriptions
 * publish nothing and it sends no email.
 */
export function EventSubscriptionForm(props: EventSubscriptionFormProps) {
  return (
    <SpaceBetween size="l">
      <DetailsSection {...props} />
      <TargetSection {...props} />
      <SourceSection {...props} />
    </SpaceBetween>
  );
}
