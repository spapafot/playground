import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { InfoLink } from '../../../components/InfoLink';
import { changedFields } from '../../../utils/changed-fields';
import { EditFunctionForm } from '../components/EditFunctionForm';
import { FunctionFormPage } from '../components/FunctionFormPage';
import { lambdaPaths } from '../lambda-paths';
import { lambdaQueryKeys, useUpdateConfiguration } from '../lambda-queries';
import type { FunctionDetail, LoggingSettings, UpdateConfigurationInput } from '../lambda-types';

type LogFormat = 'Text' | 'JSON';
const toOptions = (levels: string[]): SelectProps.Option[] => levels.map((value) => ({ value }));
const APPLICATION_LEVELS = toOptions(['TRACE', 'DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL']);
const SYSTEM_LEVELS = toOptions(['DEBUG', 'INFO', 'WARN']);
const DEFAULT_LEVEL = 'INFO';
const LOG_GROUP_PATTERN = /^[\w.\-/#]{1,512}$/;

function backPathOf(functionName: string): string {
  return lambdaPaths.function(functionName, 'configure', 'monitoringTools');
}

function toLoggingSettings(detail: FunctionDetail): LoggingSettings {
  return {
    logFormat: detail.logFormat === 'JSON' ? 'JSON' : 'Text',
    applicationLogLevel: detail.applicationLogLevel ?? undefined,
    systemLogLevel: detail.systemLogLevel ?? undefined,
    logGroup: detail.logGroup,
  };
}

function describeLogging({ logFormat, applicationLogLevel, systemLogLevel }: FunctionDetail) {
  return logFormat === 'JSON'
    ? `The log format is JSON now, with the application log level ${applicationLogLevel ?? DEFAULT_LEVEL} and the system log level ${systemLogLevel ?? DEFAULT_LEVEL}.`
    : 'The log format is Text now, which has no log levels.';
}

function LoggingForm({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { functionName } = functionDetail;
  const defaultLogGroup = `/aws/lambda/${functionName}`;
  const mutation = useUpdateConfiguration(functionName);
  const loaded = toLoggingSettings(functionDetail);
  const {
    state: stored,
    hasChanged,
    reloadAfter,
  } = useLoadedState(lambdaQueryKeys.function(functionName), functionDetail);
  const [logFormat, setLogFormat] = useState(loaded.logFormat);
  const [applicationLogLevel, setApplicationLogLevel] = useState(
    loaded.applicationLogLevel ?? DEFAULT_LEVEL,
  );
  const [systemLogLevel, setSystemLogLevel] = useState(loaded.systemLogLevel ?? DEFAULT_LEVEL);
  const [isCustomGroup, setIsCustomGroup] = useState(functionDetail.logGroup !== defaultLogGroup);
  const [logGroup, setLogGroup] = useState(functionDetail.logGroup);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const isGroupValid = !isCustomGroup || LOG_GROUP_PATTERN.test(logGroup);

  function getInput(): UpdateConfigurationInput | undefined {
    setIsSubmitted(true);
    if (!isGroupValid) return undefined;
    const logging = changedFields<LoggingSettings>(loaded, {
      logFormat,
      // Text logs have no levels
      ...(logFormat === 'JSON' ? { applicationLogLevel, systemLogLevel } : {}),
      logGroup: isCustomGroup ? logGroup : defaultLogGroup,
    });
    if (Object.keys(logging).length === 0) return {};
    if (!logging.applicationLogLevel && !logging.systemLogLevel) return { logging };
    return {
      // Text logs have no levels, so with a level the format and the other level go along
      logging:
        stored.logFormat === 'JSON'
          ? logging
          : { ...logging, logFormat, applicationLogLevel, systemLogLevel },
      loaded: { logFormat: stored.logFormat },
    };
  }

  return (
    <EditFunctionForm
      functionName={functionName}
      title="Edit logging configuration"
      backPath={backPathOf(functionName)}
      mutation={mutation}
      getInput={getInput}
      reloadAfter={reloadAfter}
      notice={
        hasChanged && (
          <ChangedElsewhereAlert setting="The logging configuration of the function">
            {describeLogging(stored)} Saving again uses the settings above.
          </ChangedElsewhereAlert>
        )
      }
    >
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Logging configuration" />}>
            Logging configuration
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField
            label="Log format"
            description="JSON logs are structured, so you can search them and filter them by level."
          >
            <RadioGroup
              ariaLabel="Log format"
              value={logFormat}
              onChange={({ detail }) => setLogFormat(detail.value as LogFormat)}
              items={[
                { value: 'Text', label: 'Text' },
                { value: 'JSON', label: 'JSON' },
              ]}
            />
          </FormField>
          {logFormat === 'JSON' && (
            <SpaceBetween size="l">
              <FormField
                label="Application log level"
                description="Lambda keeps the function's own log lines of this level and above."
              >
                <Select
                  selectedOption={{ value: applicationLogLevel }}
                  options={APPLICATION_LEVELS}
                  ariaLabel="Application log level"
                  onChange={({ detail }) =>
                    setApplicationLogLevel(detail.selectedOption.value ?? DEFAULT_LEVEL)
                  }
                />
              </FormField>
              <FormField
                label="System log level"
                description="Lambda writes its own records of this level and above."
              >
                <Select
                  selectedOption={{ value: systemLogLevel }}
                  options={SYSTEM_LEVELS}
                  ariaLabel="System log level"
                  onChange={({ detail }) =>
                    setSystemLogLevel(detail.selectedOption.value ?? DEFAULT_LEVEL)
                  }
                />
              </FormField>
            </SpaceBetween>
          )}
          <FormField label="CloudWatch log group">
            <RadioGroup
              ariaLabel="CloudWatch log group"
              value={isCustomGroup ? 'custom' : 'default'}
              onChange={({ detail }) => {
                const isCustom = detail.value === 'custom';
                setIsCustomGroup(isCustom);
                setLogGroup(isCustom ? '' : defaultLogGroup);
              }}
              items={[
                { value: 'default', label: 'Default', description: defaultLogGroup },
                { value: 'custom', label: 'Custom' },
              ]}
            />
          </FormField>
          {isCustomGroup && (
            <FormField
              label="Custom log group"
              description="Your execution role must have permission to write to it."
              errorText={
                isSubmitted && !isGroupValid
                  ? 'Use letters, numbers, periods, hyphens, underscores, slashes and #.'
                  : undefined
              }
            >
              <Input
                value={logGroup}
                ariaLabel="Custom log group"
                onChange={({ detail }) => setLogGroup(detail.value.trim())}
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
    </EditFunctionForm>
  );
}

export function EditLoggingPage() {
  return (
    <FunctionFormPage>
      {(functionDetail) => <LoggingForm functionDetail={functionDetail} />}
    </FunctionFormPage>
  );
}

function MonitoringToolsForm({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { functionName } = functionDetail;
  const mutation = useUpdateConfiguration(functionName);
  const wasTracing = functionDetail.tracingMode === 'Active';
  const [isTracing, setIsTracing] = useState(wasTracing);
  return (
    <EditFunctionForm
      functionName={functionName}
      title="Edit monitoring tools"
      backPath={backPathOf(functionName)}
      mutation={mutation}
      getInput={(): UpdateConfigurationInput =>
        isTracing === wasTracing ? {} : { tracingMode: isTracing ? 'Active' : 'PassThrough' }
      }
    >
      <Container header={<Header variant="h2">AWS X-Ray</Header>}>
        <Toggle
          checked={isTracing}
          onChange={({ detail }) => setIsTracing(detail.checked)}
          description="Sends a trace of sampled invocations to X-Ray. Your execution role must have permission to write traces."
        >
          Lambda service traces
        </Toggle>
      </Container>
    </EditFunctionForm>
  );
}

export function EditMonitoringToolsPage() {
  return (
    <FunctionFormPage>
      {(functionDetail) => <MonitoringToolsForm functionDetail={functionDetail} />}
    </FunctionFormPage>
  );
}
