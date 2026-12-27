import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import type { LogGroupChoice, LogGroupValues } from './log-groups';

const LOG_GROUP_ROWS = 3;
const ONE_PER_LINE = 'Enter one per line.';

interface LogGroupsFieldsProps {
  values: LogGroupValues;
  onChange: (changes: Partial<LogGroupValues>) => void;
  errorText: string | null | undefined;
  /** The service refuses the name of a log group that does not exist. */
  mustExist?: boolean;
}

/** The log groups that hold the traces of an agent, by their names or by prefixes. */
export function LogGroupsFields({ values, onChange, errorText, mustExist }: LogGroupsFieldsProps) {
  const { logGroupChoice, logGroups } = values;
  const hasNames = logGroupChoice === 'NAMES';
  return (
    <SpaceBetween size="l">
      <FormField label="Log groups">
        <RadioGroup
          ariaLabel="Log groups"
          value={logGroupChoice}
          onChange={({ detail }) => onChange({ logGroupChoice: detail.value as LogGroupChoice })}
          items={[
            { value: 'NAMES', label: 'Names' },
            {
              value: 'PREFIXES',
              label: 'Name prefixes',
              description: 'Every log group whose name starts with one of them.',
            },
          ]}
        />
      </FormField>
      <FormField
        label={hasNames ? 'Log group names' : 'Log group name prefixes'}
        constraintText={
          hasNames && mustExist ? `${ONE_PER_LINE} Each log group must exist.` : ONE_PER_LINE
        }
        errorText={errorText}
      >
        <Textarea
          value={logGroups}
          rows={LOG_GROUP_ROWS}
          placeholder={
            hasNames
              ? '/aws/bedrock-agentcore/runtimes/<runtime id>'
              : '/aws/bedrock-agentcore/runtimes/'
          }
          onChange={({ detail }) => onChange({ logGroups: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}
