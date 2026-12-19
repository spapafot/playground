import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { KeyboardEvent } from 'react';

import { JsonEditor } from '../../../../components/JsonEditor';
import { LoadingState } from '../../../../components/LoadingState';
import { useFollowLink } from '../../../../components/RouterLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { cloudwatchPaths } from '../../cloudwatch-paths';
import type { TimeZoneMode } from '../logs-format';
import { useLogGroups } from '../logs-queries';
import {
  cleanQueryErrorMessage,
  discoverFields,
  failedStatusText,
  isQueryRunning,
  planRun,
  type QueryTab,
  SAMPLE_QUERIES,
  toQueryWindow,
} from './insights-model';
import { useQueryResults, useStartQuery, useStopQuery } from './insights-queries';
import type { QueryResult } from './insights-types';
import { InsightsResults } from './InsightsResults';
import { logGroupsOfClass, withPatternCommand, withStatsCommand } from './query-commands';
import { QueryScope } from './QueryScope';

const EDITOR_HEIGHT_PX = 120;

interface QueryTabPanelProps {
  tab: QueryTab;
  onChange: (changes: Partial<QueryTab>) => void;
  timeZone: TimeZoneMode;
  onTimeZoneChange: (timeZone: TimeZoneMode) => void;
  /** Opens "Save query" for this tab. */
  onSave: () => void;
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
export function QueryTabPanel({
  tab,
  onChange,
  timeZone,
  onTimeZoneChange,
  onSave,
}: QueryTabPanelProps) {
  const logGroups = useLogGroups();
  const followLink = useFollowLink();
  const startQuery = useStartQuery();
  const stopQuery = useStopQuery();
  const results = useQueryResults(tab.queryId);
  const result = results.data;
  const isRunning =
    startQuery.isPending ||
    (tab.queryId !== null && !results.error && isQueryRunning(result?.status));
  // "All log groups" needs the list; a selection or a SOURCE query does not
  const isWaitingForLogGroups = logGroups.isPending && tab.logGroupNames.length === 0;

  /** Runs the editor's query, or `queryText` after putting it into the editor. */
  function run(queryText: string = tab.queryText): void {
    if (isRunning || isWaitingForLogGroups) return;
    const plan = planRun({
      queryText,
      selectedLogGroupNames: tab.logGroupNames,
      allLogGroupNames: logGroupsOfClass(logGroups.data ?? [], tab.logClass).map(
        (group) => group.name,
      ),
    });
    if ('error' in plan) {
      onChange({ queryText, runError: plan.error });
      return;
    }
    onChange({ queryText, runError: null });
    startQuery.mutate(
      {
        queryString: queryText,
        logGroupNames: plan.logGroupNames,
        ...toQueryWindow(tab.rangeId, Date.now(), tab.customRange),
      },
      {
        onSuccess: (queryId) => onChange({ queryId, ranQueryText: queryText }),
        onError: (error) =>
          onChange({ queryId: null, runError: cleanQueryErrorMessage(error.message) }),
      },
    );
  }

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
    return (
      <InsightsResults
        key={result.id}
        result={result}
        queryText={tab.ranQueryText}
        timeZone={timeZone}
      />
    );
  }

  return (
    <SpaceBetween size="l">
      <Container>
        <SpaceBetween size="m">
          <QueryScope
            tab={tab}
            onChange={onChange}
            timeZone={timeZone}
            onTimeZoneChange={onTimeZoneChange}
          />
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
            <Button onClick={() => run(withStatsCommand(tab.queryText))}>
              Add stats to visualize
            </Button>
            <Button onClick={() => run(withPatternCommand(tab.queryText))}>Analyze patterns</Button>
            <Button
              href={cloudwatchPaths.liveTailFor({ logGroupNames: tab.logGroupNames })}
              onFollow={followLink}
            >
              Live tail
            </Button>
            <Button onClick={onSave}>Save</Button>
            {isRunning && tab.queryId !== null && (
              <Button
                loading={stopQuery.isPending}
                onClick={() => tab.queryId !== null && stopQuery.mutate(tab.queryId)}
              >
                Cancel
              </Button>
            )}
            <Button
              variant="primary"
              loading={isRunning}
              disabled={isWaitingForLogGroups}
              onClick={() => run()}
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
