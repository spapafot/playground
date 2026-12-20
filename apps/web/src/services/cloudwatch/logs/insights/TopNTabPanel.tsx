import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import type { TimeZoneMode } from '../logs-format';
import {
  failedStatusText,
  isQueryRunning,
  type QueryTab,
  type QueryTabChanges,
} from './insights-model';
import { InsightsResults } from './InsightsResults';
import { QueryScope } from './QueryScope';
import {
  buildTopNQuery,
  MAX_TOP_N,
  MIN_TOP_N,
  TOP_N_AGGREGATION_OPTIONS,
  type TopNErrors,
  type TopNSettings,
  validateTopN,
} from './top-n';
import { useQueryRun } from './use-query-run';

interface TopNTabPanelProps {
  tab: QueryTab;
  onChange: (changes: QueryTabChanges) => void;
  timeZone: TimeZoneMode;
  onTimeZoneChange: (timeZone: TimeZoneMode) => void;
  /** Opens the generated query in a query tab, to change it there. */
  onOpenQuery: (queryText: string) => void;
}

/**
 * A Top N tab (built without a capture): the values of one field that contribute the most log
 * events, or the most of a numeric field, over the tab's log groups and time range. It runs a
 * Logs Insights stats query, whose results the Visualization tab draws as bars.
 */
export function TopNTabPanel({
  tab,
  onChange,
  timeZone,
  onTimeZoneChange,
  onOpenQuery,
}: TopNTabPanelProps) {
  const queryRun = useQueryRun(tab, onChange);
  const { results, isRunning, isWaitingForLogGroups, stopQuery } = queryRun;
  const [errors, setErrors] = useState<TopNErrors>({});
  const settings = tab.topN;
  const result = results.data;
  const failedText = result ? failedStatusText(result.status) : null;
  const selectedAggregation = TOP_N_AGGREGATION_OPTIONS.find(
    (option) => option.value === settings.aggregation,
  );

  function changeSettings(changes: Partial<TopNSettings>): void {
    onChange({ topN: { ...settings, ...changes } });
  }

  function run(): void {
    const found = validateTopN(settings);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    queryRun.run(buildTopNQuery(settings));
  }

  function renderResults() {
    if (tab.runError) return <Alert type="error">{tab.runError}</Alert>;
    if (tab.queryId === null) {
      return isRunning ? <LoadingState text="Running query" /> : null;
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
      <Container
        header={
          <Header
            variant="h2"
            description="The values of a field with the most log events, or the largest sum of a numeric field."
          >
            Top N
          </Header>
        }
      >
        <SpaceBetween size="m">
          <QueryScope
            tab={tab}
            onChange={onChange}
            timeZone={timeZone}
            onTimeZoneChange={onTimeZoneChange}
          />
          <ColumnLayout columns={4}>
            <FormField
              label="Contributor field"
              constraintText="For example level or @logStream."
              errorText={errors.contributorField}
            >
              <Input
                value={settings.contributorField}
                onChange={({ detail }) => changeSettings({ contributorField: detail.value })}
              />
            </FormField>
            <FormField label="Rank by">
              <Select
                selectedOption={selectedAggregation ?? null}
                options={[...TOP_N_AGGREGATION_OPTIONS]}
                onChange={({ detail }) =>
                  changeSettings({
                    aggregation: detail.selectedOption.value === 'sum' ? 'sum' : 'count',
                  })
                }
              />
            </FormField>
            {settings.aggregation === 'sum' && (
              <FormField
                label="Field to add up"
                constraintText="A numeric field, for example bytes."
                errorText={errors.sumField}
              >
                <Input
                  value={settings.sumField}
                  onChange={({ detail }) => changeSettings({ sumField: detail.value })}
                />
              </FormField>
            )}
            <FormField
              label="Number of contributors"
              constraintText={`From ${MIN_TOP_N} to ${MAX_TOP_N}.`}
              errorText={errors.limit}
            >
              <Input
                type="number"
                inputMode="numeric"
                value={settings.limit}
                onChange={({ detail }) => changeSettings({ limit: detail.value })}
              />
            </FormField>
          </ColumnLayout>
          <div className="lc-insights-run-row">
            <Button
              onClick={() => {
                const found = validateTopN(settings);
                setErrors(found);
                if (Object.keys(found).length === 0) onOpenQuery(buildTopNQuery(settings));
              }}
            >
              Open as query
            </Button>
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
              onClick={run}
            >
              Run
            </Button>
          </div>
          {tab.ranQueryText !== '' && (
            <Box variant="small" color="text-body-secondary">
              Query: <span className="lc-logs-event-text">{tab.ranQueryText}</span>
            </Box>
          )}
        </SpaceBetween>
      </Container>
      {renderResults()}
    </SpaceBetween>
  );
}
