import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { MAX_QUERY_LOG_GROUPS } from '../../logs/insights/insights-model';
import { useLogGroups } from '../../logs/logs-queries';
import { splitLogWidgetQuery } from '../log-widget';
import { EditorModal } from './EditorModal';

const QUERY_ROWS = 6;
export const DEFAULT_LOG_WIDGET_QUERY =
  'fields @timestamp, @message, @logStream, @log\n| sort @timestamp desc\n| limit 20';

interface LogWidgetEditorProps {
  initialTitle: string;
  /** The stored "SOURCE '<group>' | ..." query; empty for a new widget. */
  initialQuery: string;
  isNew: boolean;
  onSubmit: (title: string, logGroupNames: string[], queryString: string) => void;
  onDismiss: () => void;
}

interface LogWidgetErrors {
  logGroups?: string;
  query?: string;
}

function validate(logGroupNames: readonly string[], queryString: string): LogWidgetErrors {
  const errors: LogWidgetErrors = {};
  if (logGroupNames.length === 0) errors.logGroups = 'Choose at least one log group.';
  if (logGroupNames.length > MAX_QUERY_LOG_GROUPS) {
    errors.logGroups = `Choose up to ${MAX_QUERY_LOG_GROUPS} log groups.`;
  }
  if (queryString.trim() === '') errors.query = 'Enter a query.';
  return errors;
}

/** Logs table widget: a Logs Insights query over the log groups you choose. */
export function LogWidgetEditor({
  initialTitle,
  initialQuery,
  isNew,
  onSubmit,
  onDismiss,
}: LogWidgetEditorProps) {
  const logGroups = useLogGroups();
  const initial = splitLogWidgetQuery(initialQuery);
  const [title, setTitle] = useState(initialTitle);
  const [logGroupNames, setLogGroupNames] = useState<readonly string[]>(initial.logGroupNames);
  const [queryString, setQueryString] = useState(
    initialQuery.trim() === '' ? DEFAULT_LOG_WIDGET_QUERY : initial.queryString,
  );
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = isSubmitted ? validate(logGroupNames, queryString) : {};
  const options = (logGroups.data ?? []).map((group) => ({ value: group.name, label: group.name }));
  // A stored log group that no longer exists still shows, so it can be cleared
  const missingOptions = logGroupNames
    .filter((name) => !options.some((option) => option.value === name))
    .map((name) => ({ value: name, label: name, description: 'Log group not found' }));

  return (
    <EditorModal
      header={isNew ? 'Add logs table widget' : 'Edit logs table widget'}
      submitText={isNew ? 'Create widget' : 'Update widget'}
      onDismiss={onDismiss}
      onSubmit={() => {
        setIsSubmitted(true);
        const found = validate(logGroupNames, queryString);
        if (found.logGroups || found.query) return;
        onSubmit(title.trim() || 'Logs table', [...logGroupNames], queryString);
      }}
    >
      <SpaceBetween size="l">
        <FormField
          label={
            <>
              Widget title - <i>optional</i>
            </>
          }
        >
          <Input
            value={title}
            placeholder="Logs table"
            ariaLabel="Widget title"
            onChange={({ detail }) => setTitle(detail.value)}
          />
        </FormField>
        <FormField label="Log groups" errorText={errors.logGroups}>
          <Multiselect
            selectedOptions={[...options, ...missingOptions].filter((option) =>
              logGroupNames.includes(option.value),
            )}
            options={[...options, ...missingOptions]}
            onChange={({ detail }) =>
              setLogGroupNames(detail.selectedOptions.flatMap((option) => option.value ?? []))
            }
            placeholder="Select log groups"
            filteringType="auto"
            statusType={logGroups.isPending ? 'loading' : logGroups.isError ? 'error' : 'finished'}
            loadingText="Loading log groups"
            errorText={logGroups.error?.message}
            empty="No log groups"
            ariaLabel="Log groups"
          />
        </FormField>
        <FormField
          label="Query"
          errorText={errors.query}
          constraintText="Logs Insights query syntax. The dashboard's time range applies."
        >
          <Textarea
            value={queryString}
            rows={QUERY_ROWS}
            ariaLabel="Query"
            onChange={({ detail }) => setQueryString(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </EditorModal>
  );
}
