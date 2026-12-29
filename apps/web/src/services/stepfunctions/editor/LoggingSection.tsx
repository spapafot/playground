import Autosuggest from '@cloudscape-design/components/autosuggest';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { useLogGroupNames } from '../stepfunctions-queries';
import type { LogLevel } from '../stepfunctions-types';
import { type EditorValues, logGroupNameOf } from './editor-values';

const LOG_LEVELS: readonly LogLevel[] = ['ALL', 'ERROR', 'FATAL', 'OFF'];
const LOG_LEVEL_OPTIONS = LOG_LEVELS.map((value) => ({ value, label: value }));

interface LoggingSectionProps {
  values: EditorValues;
  onChange: (changes: Partial<EditorValues>) => void;
  logGroupError?: string;
}

/** The fields under the log level are built without a capture. */
export function LoggingSection({ values, onChange, logGroupError }: LoggingSectionProps) {
  const isOn = values.logLevel !== 'OFF';
  const logGroups = useLogGroupNames(isOn);
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Logging" />}
          description="You can log your state machine's execution history to CloudWatch Logs. For Express state machines, you must enable logging to inspect and debug executions."
        >
          Logging
        </Header>
      }
    >
      <SpaceBetween size="m">
        <FormField label="Log level" description="Indicates which execution history events to log">
          <Select
            options={LOG_LEVEL_OPTIONS}
            selectedOption={{ value: values.logLevel, label: values.logLevel }}
            onChange={({ detail }) =>
              onChange({ logLevel: detail.selectedOption.value as LogLevel })
            }
          />
        </FormField>
        {isOn && (
          <FormField
            label="CloudWatch log group"
            description="Choose a log group or enter a name. Playground creates a log group that does not exist."
            errorText={logGroupError}
          >
            <Autosuggest
              value={logGroupNameOf(values)}
              options={(logGroups.data ?? []).map((value) => ({ value }))}
              statusType={logGroups.isPending ? 'loading' : logGroups.error ? 'error' : 'finished'}
              loadingText="Loading log groups"
              errorText="The log groups could not be loaded."
              empty="No log groups"
              enteredTextLabel={(text) => `Use: "${text}"`}
              ariaLabel="CloudWatch log group"
              onChange={({ detail }) => onChange({ logGroupName: detail.value })}
            />
          </FormField>
        )}
        {isOn && (
          <Checkbox
            checked={values.includesExecutionData}
            description="Log the input, the output and other data of the executions."
            onChange={({ detail }) => onChange({ includesExecutionData: detail.checked })}
          >
            Include execution data
          </Checkbox>
        )}
      </SpaceBetween>
    </Container>
  );
}
