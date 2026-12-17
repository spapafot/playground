import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import { useState } from 'react';

import { ResourceArnField } from '../../components/ResourceArnField';
import { OptionalLabel } from '../OptionalLabel';
import type { SourceFormProps } from './source-form';
import { permissionNote, SourceFormFrame } from './SourceFormFrame';

/** arn:aws:logs:<region>:<account>:log-group:<name>[:*] */
const LOG_GROUP_ARN_PATTERN = /^arn:aws:logs:.+?:log-group:(.+?)(?::\*)?$/;

export function LogsSourceForm({ functionDetail, onSubmit }: SourceFormProps) {
  const [logGroup, setLogGroup] = useState('');
  const [filterName, setFilterName] = useState('');
  const [filterPattern, setFilterPattern] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const logGroupName = LOG_GROUP_ARN_PATTERN.exec(logGroup)?.[1] ?? logGroup;
  let logGroupError: string | undefined;
  if (!logGroupName) {
    logGroupError = 'Choose a log group.';
  } else if (logGroupName === `/aws/lambda/${functionDetail.functionName}`) {
    logGroupError = 'The function writes to this log group, so it would invoke itself without end.';
  }

  function submit(): void {
    setIsSubmitted(true);
    if (logGroupError || !filterName.trim()) return;
    const input = {
      source: 'logs' as const,
      logGroupName,
      filterName: filterName.trim(),
      filterPattern,
    };
    onSubmit({ kind: 'push', input }, logGroupName);
  }

  return (
    <SourceFormFrame note={permissionNote('Amazon CloudWatch Logs')} onSubmit={submit}>
      <ResourceArnField
        type="log-groups"
        label="Log group"
        description="Select the log group that serves as the event source. Events sent to the log group trigger your Lambda function."
        errorText={isSubmitted ? logGroupError : undefined}
        value={logGroup}
        onChange={setLogGroup}
      />
      <FormField
        label="Filter name"
        description="Choose a name for your filter."
        errorText={isSubmitted && !filterName.trim() ? 'Enter a filter name.' : undefined}
      >
        <Input
          value={filterName}
          ariaLabel="Filter name"
          onChange={({ detail }) => setFilterName(detail.value)}
        />
      </FormField>
      <FormField
        label={<OptionalLabel text="Filter pattern" />}
        description="Only log events that match the pattern invoke the function. Leave the box empty for every event."
      >
        <Input
          value={filterPattern}
          ariaLabel="Filter pattern"
          placeholder="e.g. ERROR"
          onChange={({ detail }) => setFilterPattern(detail.value)}
        />
      </FormField>
    </SourceFormFrame>
  );
}
