import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { LOG_LEVEL_LABELS, type LoggingDraft } from './logging-draft';
import { OptionalLabel } from './OptionalLabel';

const LOG_LEVEL_OPTIONS = Object.entries(LOG_LEVEL_LABELS).map(([value, label]) => ({
  value,
  label,
}));

interface LoggingFieldsProps {
  value: LoggingDraft;
  /** Used when the log group field stays empty. */
  suggestedLogGroupName: string;
  logGroupDescription: string;
  /** The checkbox that adds the events themselves to the log. */
  dataLabel: string;
  dataDescription: string;
  errorText?: string;
  onChange: (value: LoggingDraft) => void;
}

export function LoggingFields({
  value,
  suggestedLogGroupName,
  logGroupDescription,
  dataLabel,
  dataDescription,
  errorText,
  onChange,
}: LoggingFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Log level">
        <Select
          selectedOption={LOG_LEVEL_OPTIONS.find((option) => option.value === value.level) ?? null}
          options={LOG_LEVEL_OPTIONS}
          onChange={({ detail }) =>
            onChange({ ...value, level: detail.selectedOption.value as LoggingDraft['level'] })
          }
        />
      </FormField>
      {value.level !== 'OFF' && (
        <FormField
          label={<OptionalLabel>CloudWatch log group</OptionalLabel>}
          description={
            value.goesElsewhere
              ? 'The records go to no log group now. Leave this empty to keep it that way.'
              : logGroupDescription
          }
          errorText={errorText}
        >
          <Input
            value={value.logGroupName}
            placeholder={value.goesElsewhere ? undefined : suggestedLogGroupName}
            onChange={({ detail }) => onChange({ ...value, logGroupName: detail.value })}
          />
        </FormField>
      )}
      {value.level !== 'OFF' && (
        <Checkbox
          checked={value.includesData}
          description={dataDescription}
          onChange={({ detail }) => onChange({ ...value, includesData: detail.checked })}
        >
          {dataLabel}
        </Checkbox>
      )}
    </SpaceBetween>
  );
}
