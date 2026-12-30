import DatePicker from '@cloudscape-design/components/date-picker';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import { useState } from 'react';

import { StreamField } from '../../../../components/StreamField';
import { TagsEditor } from '../../../../components/TagsEditor';
import { DATE_LOCALE } from '../../../../utils/date-locale';
import { type TagDraft, toTagMap, validateTags } from '../../../../utils/tags';
import { ResourceArnField } from '../../components/ResourceArnField';
import type { StartingPosition } from '../../lambda-types';
import { resourceName } from '../../resource-links';
import { PollerFields } from '../PollerFields';
import {
  hasErrors,
  newPollerDraft,
  POLLER_CAPABILITIES,
  type PollerDraft,
  type PollerSource,
  toPollerSettings,
  validatePoller,
} from '../poller-form';
import { POLLER_SOURCE_TEXTS } from './poller-source-texts';
import type { SourceFormProps } from './source-form';
import { SourceFormFrame } from './SourceFormFrame';
import {
  EMPTY_SOURCE_NAMES,
  SourceNameFields,
  type SourceNames,
  toSourceNameInput,
  validateSourceNames,
} from './SourceNameFields';

const AT_TIMESTAMP = 'AT_TIMESTAMP';
const STARTING_POSITIONS: (SelectProps.Option & { value: StartingPosition })[] = [
  { value: 'LATEST', label: 'Latest' },
  { value: 'TRIM_HORIZON', label: 'Trim horizon' },
  { value: AT_TIMESTAMP, label: 'At timestamp' },
];

interface SourceArnFieldProps {
  source: PollerSource;
  arn: string;
  errorText: string | undefined;
  onChange: (arn: string) => void;
}

function SourceArnField({ source, arn, errorText, onChange }: SourceArnFieldProps) {
  const { label, description, optionType } = POLLER_SOURCE_TEXTS[source];
  const fieldProps = { label, description, errorText, value: arn };
  if (source === 'kinesis') {
    return (
      <StreamField {...fieldProps} service="kinesis" onChange={(value) => onChange(value.trim())} />
    );
  }
  if (optionType) return <ResourceArnField {...fieldProps} type={optionType} onChange={onChange} />;
  return (
    <FormField label={label} description={description} errorText={errorText}>
      <Input
        value={arn}
        ariaLabel={label}
        placeholder="ARN"
        onChange={({ detail }) => onChange(detail.value.trim())}
      />
    </FormField>
  );
}

interface PollerSourceFormProps extends Pick<SourceFormProps, 'onSubmit'> {
  source: PollerSource;
}

/** Add trigger for the sources that Lambda polls through an event source mapping. */
export function PollerSourceForm({ source, onSubmit }: PollerSourceFormProps) {
  const capabilities = POLLER_CAPABILITIES[source];
  const texts = POLLER_SOURCE_TEXTS[source];
  const [arn, setArn] = useState('');
  const [names, setNames] = useState<SourceNames>(EMPTY_SOURCE_NAMES);
  const [position, setPosition] = useState<StartingPosition>('LATEST');
  const [startingDate, setStartingDate] = useState('');
  const [draft, setDraft] = useState<PollerDraft>(() => newPollerDraft(capabilities));
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const isArnValid = texts.arnPattern.test(arn);
  const nameErrors = validateSourceNames(source, names);
  const pollerErrors = validatePoller(draft, capabilities);
  const tagErrors = validateTags(tags);
  const isDateMissing = position === AT_TIMESTAMP && !startingDate;
  const arnError = isSubmitted && !isArnValid ? texts.errorText : undefined;
  // DynamoDB streams keep one day of records and cannot start at a date
  const positions = STARTING_POSITIONS.filter(
    ({ value }) => value !== AT_TIMESTAMP || source !== 'dynamodb',
  );

  function submit(): void {
    setIsSubmitted(true);
    if (!isArnValid || isDateMissing || hasErrors(nameErrors) || hasErrors(pollerErrors)) return;
    if (tagErrors.some(Boolean)) return;
    const input = {
      eventSourceArn: arn,
      ...toPollerSettings(draft, capabilities),
      ...toSourceNameInput(names),
      startingPosition: capabilities.startingPosition ? position : undefined,
      startingPositionTimestamp:
        position === AT_TIMESTAMP ? new Date(startingDate).toISOString() : undefined,
      tags: tags.length > 0 ? toTagMap(tags) : undefined,
    };
    onSubmit({ kind: 'mapping', input }, resourceName(arn));
  }

  return (
    <SourceFormFrame
      note={`In order to read from the ${texts.name} trigger, your execution role must have proper permissions.`}
      onSubmit={submit}
    >
      <SourceArnField source={source} arn={arn} errorText={arnError} onChange={setArn} />
      <SourceNameFields
        source={source}
        names={names}
        errors={isSubmitted ? nameErrors : {}}
        onChange={setNames}
      />
      {capabilities.startingPosition && (
        <FormField
          label="Starting position"
          description="The position in the stream to start reading from."
        >
          <Select
            selectedOption={positions.find(({ value }) => value === position) ?? null}
            options={positions}
            ariaLabel="Starting position"
            onChange={({ detail }) => setPosition(detail.selectedOption.value as StartingPosition)}
          />
        </FormField>
      )}
      {position === AT_TIMESTAMP && (
        <FormField
          label="Starting date"
          description="Lambda reads the records from the start of this day in UTC."
          errorText={isSubmitted && isDateMissing ? 'Enter a date.' : undefined}
        >
          <DatePicker
            locale={DATE_LOCALE}
            value={startingDate}
            placeholder="YYYY/MM/DD"
            ariaLabel="Starting date"
            openCalendarAriaLabel={() => 'Choose the starting date'}
            onChange={({ detail }) => setStartingDate(detail.value)}
          />
        </FormField>
      )}
      <hr className="lambda-divider" />
      <PollerFields
        capabilities={capabilities}
        draft={draft}
        errors={isSubmitted ? pollerErrors : {}}
        onChange={(changes) => setDraft((current) => ({ ...current, ...changes }))}
      />
      <ExpandableSection headerText="Additional settings">
        <FormField
          label="Tags"
          description="Enter the tags that you want to associate with this resource."
          stretch
        >
          <TagsEditor
            tags={tags}
            keyErrors={isSubmitted ? tagErrors : undefined}
            onChange={setTags}
          />
        </FormField>
      </ExpandableSection>
    </SourceFormFrame>
  );
}
