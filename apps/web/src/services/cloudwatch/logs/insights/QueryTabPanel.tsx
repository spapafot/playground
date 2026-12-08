import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import Multiselect from '@cloudscape-design/components/multiselect';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { KeyboardEvent } from 'react';

import { JsonEditor } from '../../../../components/JsonEditor';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import type { TimeZoneMode } from '../logs-format';
import { useLogGroups } from '../logs-queries';
import {
  cleanQueryErrorMessage,
  discoverFields,
  failedStatusText,
  INSIGHTS_RANGES,
  isQueryRunning,
  planRun,
  type QueryTab,
  SAMPLE_QUERIES,
  toQueryWindow,
} from './insights-model';
import { useQueryResults, useStartQuery } from './insights-queries';
import type { QueryResult } from './insights-types';
import { InsightsResultsTable } from './InsightsResultsTable';

const TIME_ZONE_OPTIONS: SelectProps.Option[] = [
  { value: 'utc', label: 'UTC timezone' },
  { value: 'local', label: 'Local timezone' },
];
const RANGE_OPTIONS = INSIGHTS_RANGES.map((range) => ({ id: range.id, text: range.label }));
const EDITOR_HEIGHT_PX = 120;

interface QueryTabPanelProps {
  tab: QueryTab;
  onChange: (changes: Partial<QueryTab>) => void;
  timeZone: TimeZoneMode;
  onTimeZoneChange: (timeZone: TimeZoneMode) => void;
}

function isRunShortcut(event: KeyboardEvent): boolean {
  return event.key === 'Enter' && (event.ctrlKey || event.metaKey);
}

/** The welcome panel before the first run, with the samples the emulator can run. */
function WelcomePanel({ onSample }: { onSample: (query: string) => void }) {
  return (
    <Container header={<Header variant="h2">Welcome to Log Analytics</Header>}>
      <SpaceBetween size="xs">
        <Box variant="h3">Try a query</Box>
        {SAMPLE_QUERIES.map((sample) => (
          <Link key={sample.title} variant="primary" onFollow={() => onSample(sample.query)}>
            {sample.title}
          </Link>
        ))}
      </SpaceBetween>
    </Container>
  );
}

function DiscoveredFields({ result }: { result: QueryResult }) {
  const fields = discoverFields(result.fields, result.records);
  return (
    <ExpandableSection headerText={`Discovered fields (${fields.length})`}>
      <ul className="lc-insights-discovered-fields">
        {fields.map((field) => (
          <li key={field.name}>
            <span className="lc-logs-event-text">{field.name}</span>
            <Box variant="span" color="text-body-secondary">
              {field.percent}%
            </Box>
          </li>
        ))}
      </ul>
    </ExpandableSection>
  );
}

/** One query tab of Log Analytics: scope, editor, Run and the results of the last run. */
export function QueryTabPanel({ tab, onChange, timeZone, onTimeZoneChange }: QueryTabPanelProps) {
  const logGroups = useLogGroups();
  const startQuery = useStartQuery();
  const results = useQueryResults(tab.queryId);
  const result = results.data;
  const isRunning =
    startQuery.isPending ||
    (tab.queryId !== null && !results.error && isQueryRunning(result?.status));
  // "All log groups" needs the list; a selection or a SOURCE query does not
  const isWaitingForLogGroups = logGroups.isPending && tab.logGroupNames.length === 0;

  function run(): void {
    if (isRunning || isWaitingForLogGroups) return;
    const plan = planRun({
      queryText: tab.queryText,
      selectedLogGroupNames: tab.logGroupNames,
      allLogGroupNames: (logGroups.data ?? []).map((group) => group.name),
    });
    if ('error' in plan) {
      onChange({ runError: plan.error });
      return;
    }
    onChange({ runError: null });
    startQuery.mutate(
      {
        queryString: tab.queryText,
        logGroupNames: plan.logGroupNames,
        ...toQueryWindow(tab.rangeId),
      },
      {
        onSuccess: (queryId) => onChange({ queryId }),
        onError: (error) =>
          onChange({ queryId: null, runError: cleanQueryErrorMessage(error.message) }),
      },
    );
  }

  const logGroupOptions = (logGroups.data ?? []).map((group) => ({
    value: group.name,
    label: group.name,
  }));
  const failedText = result ? failedStatusText(result.status) : null;

  function renderResults() {
    if (tab.runError) return <Alert type="error">{tab.runError}</Alert>;
    if (tab.queryId === null) {
      return startQuery.isPending ? (
        <LoadingState text="Running query" />
      ) : (
        <WelcomePanel onSample={(queryText) => onChange({ queryText })} />
      );
    }
    if (results.error) {
      return (
        <ResourceErrorAlert
          error={results.error}
          resourceLabel="query results"
          onRetry={() => void results.refetch()}
        />
      );
    }
    if (!result || isQueryRunning(result.status)) return <LoadingState text="Running query" />;
    if (failedText) return <Alert type="error">{failedText}</Alert>;
    return <InsightsResultsTable key={result.id} result={result} timeZone={timeZone} />;
  }

  return (
    <SpaceBetween size="l">
      <Container>
        <SpaceBetween size="m">
          {/* The console puts the quick ranges above the filters, "Log group" first among them */}
          <SpaceBetween direction="horizontal" size="l" alignItems="center">
            <SegmentedControl
              label="Date time range"
              selectedId={tab.rangeId}
              options={RANGE_OPTIONS}
              onChange={({ detail }) => onChange({ rangeId: detail.selectedId })}
            />
            <Select
              ariaLabel="Time zone"
              selectedOption={TIME_ZONE_OPTIONS.find((option) => option.value === timeZone) ?? null}
              options={TIME_ZONE_OPTIONS}
              onChange={({ detail }) =>
                onTimeZoneChange(detail.selectedOption.value as TimeZoneMode)
              }
            />
          </SpaceBetween>
          <div className="lc-insights-log-group-filter">
            <FormField label="Log group">
              <Multiselect
                selectedOptions={tab.logGroupNames.map((name) => ({ value: name, label: name }))}
                options={logGroupOptions}
                placeholder="All log groups"
                filteringType="auto"
                filteringPlaceholder="Find log groups"
                tokenLimit={3}
                statusType={
                  logGroups.isPending ? 'loading' : logGroups.error ? 'error' : 'finished'
                }
                loadingText="Loading log groups"
                errorText="Failed to load log groups."
                recoveryText="Retry"
                onLoadItems={() => {
                  if (logGroups.error) void logGroups.refetch();
                }}
                empty="No log groups"
                onChange={({ detail }) =>
                  onChange({
                    logGroupNames: detail.selectedOptions.map((option) => option.value ?? ''),
                  })
                }
              />
            </FormField>
          </div>
          {/* Ctrl+Enter (Cmd+Enter on a Mac) runs the query from inside the editor, as in the console */}
          <div
            className="lc-insights-editor"
            onKeyDown={(event) => {
              if (!isRunShortcut(event)) return;
              event.preventDefault();
              run();
            }}
          >
            <JsonEditor
              language="text"
              ariaLabel="Query"
              value={tab.queryText}
              height={EDITOR_HEIGHT_PX}
              onChange={(queryText) => onChange({ queryText })}
            />
          </div>
          <div className="lc-insights-run-row">
            <Button
              variant="primary"
              loading={isRunning}
              disabled={isWaitingForLogGroups}
              onClick={run}
            >
              Run
            </Button>
            <Box variant="span" color="text-body-secondary" fontSize="body-s">
              Ctrl+Enter
            </Box>
          </div>
          {result && !failedText && !isQueryRunning(result.status) && (
            <DiscoveredFields result={result} />
          )}
        </SpaceBetween>
      </Container>
      {renderResults()}
    </SpaceBetween>
  );
}
