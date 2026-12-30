import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { RouterLink } from '../../../components/RouterLink';
import { WebAclField } from '../../../components/WebAclField';
import { apigatewayPaths } from '../apigateway-paths';
import { useApigatewayAccount } from '../apigateway-queries';
import { ClientCertificateSelect } from '../client-certificates/ClientCertificateSelect';
import type { AccountSettings } from '../apigateway-types';
import { useFormFlash } from '../../../shell/use-form-flash';
import { restStageKey, useUpdateStageSettings } from './rest-stages-queries';
import {
  DEFAULT_ACCESS_LOG_FORMAT,
  describeSwitchedGroups,
  LOGGING_LEVEL_OPTIONS,
  type StageFormValues,
  stageSettingsChanges,
  toStageFormValues,
  validateStageForm,
} from './stage-form-model';
import { type LoadedStage, StageLoader } from './StageLoader';

const LOG_FORMAT_ROWS = 6;

interface EditStageFormProps extends LoadedStage {
  account: AccountSettings | undefined;
}

function EditStageForm({ apiId, stage, account }: EditStageFormProps) {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-rest-stages-edit-stage-form');
  const update = useUpdateStageSettings(apiId, stage.name);
  const {
    state: stored,
    hasChanged,
    reloadAfter,
  } = useLoadedState(restStageKey(apiId, stage.name), stage);
  // The account can be read again while the form is open
  const [opened] = useState(() => toStageFormValues(stage, account));
  const [values, setValues] = useState<StageFormValues>(opened);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const hasLogsRole = Boolean(account?.cloudwatchRoleArn);
  const errors = validateStageForm(values, hasLogsRole);
  const shown = hasSubmitted ? errors : {};
  const backHref = apigatewayPaths.restStage(apiId, stage.name);

  function change(changes: Partial<StageFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.keys(errors).length > 0) return;
    const changes = stageSettingsChanges(opened, values, stored);
    if (!changes) {
      navigate(backHref);
      return;
    }
    update.mutate(changes, {
      onSuccess: () => {
        flash.reportSuccess(`Successfully updated stage ${stage.name}.`);
        navigate(backHref);
      },
      onError: (error) => {
        if (!reloadAfter(error)) {
          flash.reportFailure(error, `Failed to update stage ${stage.name}`);
        }
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit stage {stage.name}</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={update.isPending}
            onCancel={() => navigate(backHref)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Stage details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label={
                  <>
                    Stage description - <i>optional</i>
                  </>
                }
                errorText={shown.description}
              >
                <Textarea
                  value={values.description}
                  ariaLabel="Stage description"
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
              <FormField
                label="Client certificate"
                description="The stage presents it to HTTP backends, which can check that calls come from API Gateway."
              >
                <ClientCertificateSelect
                  value={values.clientCertificateId}
                  onChange={(clientCertificateId) => change({ clientCertificateId })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Web application firewall (AWS WAF)</Header>}>
            <WebAclField
              value={values.webAclArn}
              isOptional
              description="The web ACL checks each request before the stage answers it."
              onChange={(webAclArn) => change({ webAclArn })}
            />
          </Container>
          <Container
            header={
              <Header variant="h2" description="Limits that apply to every method of the stage.">
                Throttling
              </Header>
            }
          >
            <SpaceBetween size="l">
              <Toggle
                checked={values.throttlingEnabled}
                onChange={({ detail }) => change({ throttlingEnabled: detail.checked })}
              >
                Enable throttling
              </Toggle>
              {values.throttlingEnabled && (
                <SpaceBetween size="l">
                  <FormField
                    label="Rate"
                    description="The steady number of requests per second the stage accepts."
                    errorText={shown.rateLimit}
                  >
                    <Input
                      type="number"
                      inputMode="decimal"
                      value={values.rateLimit}
                      ariaLabel="Rate"
                      onChange={({ detail }) => change({ rateLimit: detail.value })}
                    />
                  </FormField>
                  <FormField
                    label="Burst"
                    description="The most requests the stage accepts at the same moment."
                    errorText={shown.burstLimit}
                  >
                    <Input
                      type="number"
                      inputMode="numeric"
                      value={values.burstLimit}
                      ariaLabel="Burst"
                      onChange={({ detail }) => change({ burstLimit: detail.value })}
                    />
                  </FormField>
                </SpaceBetween>
              )}
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Logs and tracing</Header>}>
            <SpaceBetween size="l">
              {!hasLogsRole && (
                <Alert type="info">
                  API Gateway needs a CloudWatch Logs role before a stage can write execution logs
                  or trace data. Set one in{' '}
                  <RouterLink href={apigatewayPaths.settings}>Settings</RouterLink>.
                </Alert>
              )}
              <FormField label="CloudWatch logs" errorText={shown.loggingLevel}>
                <Select
                  selectedOption={
                    LOGGING_LEVEL_OPTIONS.find((option) => option.value === values.loggingLevel) ??
                    null
                  }
                  options={LOGGING_LEVEL_OPTIONS}
                  ariaLabel="CloudWatch logs"
                  onChange={({ detail }) =>
                    change({
                      loggingLevel: (detail.selectedOption.value ??
                        'OFF') as StageFormValues['loggingLevel'],
                    })
                  }
                />
              </FormField>
              <FormField errorText={shown.dataTrace}>
                <Checkbox
                  checked={values.dataTrace}
                  description="Logs whole requests and responses. They can hold sensitive data."
                  onChange={({ detail }) => change({ dataTrace: detail.checked })}
                >
                  Data tracing
                </Checkbox>
              </FormField>
              <Checkbox
                checked={values.detailedMetrics}
                description="Sends metrics for each method to CloudWatch."
                onChange={({ detail }) => change({ detailedMetrics: detail.checked })}
              >
                Detailed metrics
              </Checkbox>
              <Checkbox
                checked={values.tracingEnabled}
                description="Traces requests with AWS X-Ray."
                onChange={({ detail }) => change({ tracingEnabled: detail.checked })}
              >
                X-Ray tracing
              </Checkbox>
              <Toggle
                checked={values.accessLogEnabled}
                description="Writes one line per request to a log group or a Firehose stream."
                onChange={({ detail }) =>
                  change({
                    accessLogEnabled: detail.checked,
                    accessLogFormat: values.accessLogFormat || DEFAULT_ACCESS_LOG_FORMAT,
                  })
                }
              >
                Custom access logging
              </Toggle>
              {values.accessLogEnabled && (
                <SpaceBetween size="l">
                  <FormField
                    label="Access log destination ARN"
                    description="A log group gets lines only while Settings has a CloudWatch Logs role. The name of a Firehose stream has to begin with amazon-apigateway-."
                    errorText={shown.accessLogDestinationArn}
                  >
                    <Input
                      value={values.accessLogDestinationArn}
                      ariaLabel="Access log destination ARN"
                      placeholder="arn:aws:logs:region:account-id:log-group:log-group-name"
                      onChange={({ detail }) => change({ accessLogDestinationArn: detail.value })}
                    />
                  </FormField>
                  <FormField
                    label="Log format"
                    description="Uses $context variables and must include $context.requestId."
                    errorText={shown.accessLogFormat}
                  >
                    <Textarea
                      value={values.accessLogFormat}
                      rows={LOG_FORMAT_ROWS}
                      ariaLabel="Log format"
                      onChange={({ detail }) => change({ accessLogFormat: detail.value })}
                    />
                  </FormField>
                </SpaceBetween>
              )}
            </SpaceBetween>
          </Container>
          {hasChanged && (
            <ChangedElsewhereAlert setting={`Stage ${stage.name}`}>
              {describeSwitchedGroups(stage, stored)} Saving again puts your changes in place of
              that.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

function EditStageContent(loaded: LoadedStage) {
  const account = useApigatewayAccount();
  // The form starts from the account's limits, so it waits for them; a failed load falls back
  if (account.isPending) return null;
  return <EditStageForm {...loaded} account={account.data} />;
}

/** Built without a capture: the console's Edit stage, without the cache settings. */
export function EditStagePage() {
  return <StageLoader>{(loaded) => <EditStageContent {...loaded} />}</StageLoader>;
}
