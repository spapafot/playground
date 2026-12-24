import FormField from '@cloudscape-design/components/form-field';

import { type LogGroupOption, useLogGroups } from '../flow-logs/flow-logs-queries';
import { withCurrentValue } from './lookup-options';
import { LookupSelect } from './LookupSelect';

interface LogGroupFieldProps {
  label: string;
  controlId: string;
  value: string | null;
  /** What the API takes: the name of the log group or its ARN. */
  toValue: (logGroup: LogGroupOption) => string;
  errorText?: string;
  onChange: (value: string) => void;
}

/** A picker for an existing CloudWatch Logs log group. */
export function LogGroupField({
  label,
  controlId,
  value,
  toValue,
  errorText,
  onChange,
}: LogGroupFieldProps) {
  const logGroups = useLogGroups();
  const options = (logGroups.data ?? []).map((logGroup) => ({
    value: toValue(logGroup),
    label: logGroup.name,
  }));
  return (
    <FormField label={label} controlId={controlId} errorText={errorText}>
      <LookupSelect
        controlId={controlId}
        lookup={logGroups}
        options={withCurrentValue(options, value, logGroups.isSuccess)}
        selectedValue={value}
        onChange={onChange}
        resourceLabel="log groups"
        placeholder="Select a log group"
        invalid={errorText !== undefined}
      />
    </FormField>
  );
}
