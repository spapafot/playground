import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useId, useState } from 'react';

import { ServiceRoleField } from '../../../../components/ServiceRoleField';
import { useLogGroups } from '../../logs/logs-queries';
import {
  EvaluationFields,
  QUERY_RESULT_LABELS,
  StaticThresholdFields,
} from '../create-alarm/ConditionFields';
import type { AlarmWizardValues, MetricStepErrors } from '../create-alarm/create-alarm-model';
import {
  DEFAULT_AGGREGATION,
  LOG_ALARM_ROLE_PRINCIPAL,
  defaultLogRoleName,
  endOffsetOptions,
  scheduleOptions,
  startOffsetOptions,
  type LogAlarmValues,
} from './log-alarm-model';

const QUERY_ROWS = 4;
const QUERY_PLACEHOLDER = 'fields @timestamp, @message | filter @message like /ERROR/';

interface LogQueryStepProps {
  values: AlarmWizardValues;
  errors: MetricStepErrors;
  onChange: (changes: Partial<AlarmWizardValues>) => void;
}

function selected(options: readonly { value: string; label: string }[], value: string) {
  return options.find((option) => option.value === value) ?? null;
}

/**
 * Step 1 of Create alarm for the Logs data source (built without a capture): the scheduled
 * query, the role it runs as, and the conditions on its aggregated result.
 */
export function LogQueryStep({ values, errors, onChange }: LogQueryStepProps) {
  const logGroups = useLogGroups();
  const [defaultRoleName] = useState(defaultLogRoleName);
  // A FormField gives its ID to every control in it
  const endTimeId = useId();
  const log = values.log;
  const schedules = scheduleOptions(log.scheduleExpression);
  const starts = startOffsetOptions(log.startTimeOffset);
  const ends = endOffsetOptions(log.endTimeOffset);

  function changeLog(changes: Partial<LogAlarmValues>): void {
    onChange({ log: { ...log, ...changes } });
  }

  // Its own SpaceBetween: inside the step's, a fragment would be one child without gaps
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description="The CloudWatch Logs Insights query the alarm runs on a schedule. Each run aggregates the log events the query finds into one value."
          >
            Query
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField
            label="Log groups"
            description="The log groups the query searches. Up to 50."
            errorText={errors.logGroups}
          >
            <Multiselect
              selectedOptions={log.logGroupNames.map((name) => ({ value: name, label: name }))}
              options={(logGroups.data ?? []).map((group) => ({
                value: group.name,
                label: group.name,
              }))}
              filteringType="auto"
              placeholder="Choose log groups"
              ariaLabel="Log groups"
              statusType={logGroups.isPending ? 'loading' : logGroups.error ? 'error' : 'finished'}
              loadingText="Loading log groups"
              errorText="The log groups could not be loaded."
              empty="No log groups"
              onChange={({ detail }) =>
                changeLog({
                  logGroupNames: detail.selectedOptions.map((option) => option.value ?? ''),
                })
              }
            />
          </FormField>
          <FormField
            label="Query"
            description="A query that finds the log events to count, without stats: the aggregation below does that."
            constraintText="Up to 10000 characters."
            errorText={errors.query}
          >
            <Textarea
              value={log.queryString}
              rows={QUERY_ROWS}
              placeholder={QUERY_PLACEHOLDER}
              ariaLabel="Query"
              onChange={({ detail }) => changeLog({ queryString: detail.value })}
            />
          </FormField>
          <FormField
            label="Aggregation"
            description="How the log events each run finds become the value compared with the threshold, for example count(*), sum(bytes) or avg(latency)."
            errorText={errors.aggregation}
          >
            <Input
              value={log.aggregationExpression}
              placeholder={DEFAULT_AGGREGATION}
              ariaLabel="Aggregation"
              onChange={({ detail }) => changeLog({ aggregationExpression: detail.value })}
            />
          </FormField>
          <FormField label="Schedule" description="How often the query runs.">
            <Select
              selectedOption={selected(schedules, log.scheduleExpression)}
              options={schedules}
              ariaLabel="Schedule"
              onChange={({ detail }) =>
                changeLog({
                  scheduleExpression: detail.selectedOption.value ?? log.scheduleExpression,
                })
              }
            />
          </FormField>
          <FormField
            label="Query time range"
            description="The log events each run searches, counted back from the time of the run."
            errorText={errors.timeRange}
          >
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <Box>From</Box>
              <Select
                selectedOption={selected(starts, String(log.startTimeOffset))}
                options={starts}
                ariaLabel="Query time range start"
                ariaLabelledby=""
                onChange={({ detail }) =>
                  changeLog({ startTimeOffset: Number(detail.selectedOption.value) })
                }
              />
              <Box>until</Box>
              <Select
                controlId={endTimeId}
                selectedOption={selected(ends, String(log.endTimeOffset))}
                options={ends}
                ariaLabel="Query time range end"
                ariaLabelledby=""
                onChange={({ detail }) =>
                  changeLog({ endTimeOffset: Number(detail.selectedOption.value) })
                }
              />
            </SpaceBetween>
          </FormField>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="The role CloudWatch Logs runs the query as. A new role may start queries, read their results and stop them."
          >
            Service role
          </Header>
        }
      >
        <ServiceRoleField
          value={log.role}
          defaultRoleName={defaultRoleName}
          errorText={errors.role}
          serviceId="cloudwatch"
          servicePrincipal={LOG_ALARM_ROLE_PRINCIPAL}
          onChange={(role) => changeLog({ role })}
        />
      </Container>
      <Container header={<Header variant="h2">Conditions</Header>}>
        <SpaceBetween size="l">
          <StaticThresholdFields
            subject={log.aggregationExpression.trim() || DEFAULT_AGGREGATION}
            values={values}
            errors={errors}
            onChange={onChange}
          />
          <EvaluationFields
            values={values}
            errors={errors}
            onChange={onChange}
            labels={QUERY_RESULT_LABELS}
          />
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
