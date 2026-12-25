import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound, type ApiError } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { JsonEditor } from '../../../components/JsonEditor';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { unknownSinkErrors } from './pipeline-sinks';
import { PipelineTestPanel } from './PipelineTestPanel';
import { telemetryApi } from './telemetry-api';
import { pipelineStatus } from './telemetry-labels';
import { INGESTION_TABS, telemetryPaths } from './telemetry-paths';
import {
  telemetryQueryKeys,
  useCreateTelemetryPipeline,
  useTelemetryPipeline,
  useTelemetryPipelines,
  useUpdateTelemetryPipeline,
} from './telemetry-queries';
import type { PipelineConfigurationError, TelemetryPipelineDetail } from './telemetry-types';

const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;
const MIN_NAME_LENGTH = 3;
const MAX_NAME_LENGTH = 28;
const NAME_PATTERN = /^[a-z][a-z0-9-]+$/;
const EDITOR_HEIGHT = 360;
const PIPELINES_TAB_PATH = telemetryPaths.ingestionTab(INGESTION_TABS.pipelines);

/** A pipeline that takes logs over HTTP and stores them in CloudWatch Logs. */
export const DEFAULT_PIPELINE_CONFIGURATION = `pipeline:
  source:
    http: {}
  sink:
    - cloudwatch_logs: {}
`;

function validateName(name: string, takenNames: readonly string[]): string | undefined {
  if (name.length < MIN_NAME_LENGTH)
    return `Pipeline names need at least ${MIN_NAME_LENGTH} characters.`;
  if (name.length > MAX_NAME_LENGTH)
    return `Pipeline names can be up to ${MAX_NAME_LENGTH} characters.`;
  if (!NAME_PATTERN.test(name)) {
    return 'Pipeline names start with a lowercase letter and contain only lowercase letters, numbers and hyphens.';
  }
  if (takenNames.includes(name)) return 'A pipeline with this name already exists.';
  return undefined;
}

type ValidationResult =
  { kind: 'valid' } | { kind: 'invalid'; errors: PipelineConfigurationError[] };

function ValidationResultAlert({ result }: { result: ValidationResult }) {
  if (result.kind === 'valid') {
    return <Alert type="success">The configuration is valid.</Alert>;
  }
  const count = result.errors.length;
  return (
    <Alert
      type="error"
      header={`The configuration has ${count} ${count === 1 ? 'error' : 'errors'}`}
    >
      <ul>
        {result.errors.map((error, index) => (
          <li key={index}>
            {error.field === null ? error.message : `${error.field}: ${error.message}`}
          </li>
        ))}
      </ul>
    </Alert>
  );
}

interface PipelineFormProps {
  pipeline: TelemetryPipelineDetail | null;
}

function PipelineForm({ pipeline }: PipelineFormProps) {
  const isCreate = pipeline === null;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const pipelines = useTelemetryPipelines();
  const createPipeline = useCreateTelemetryPipeline();
  const updatePipeline = useUpdateTelemetryPipeline(pipeline?.name ?? '');
  const { state, hasChanged, reloadAfter } = useLoadedState(
    telemetryQueryKeys.pipeline(pipeline?.name ?? ''),
    pipeline,
  );
  const [name, setName] = useState('');
  const [configuration, setConfiguration] = useState(
    pipeline?.configuration ?? DEFAULT_PIPELINE_CONFIGURATION,
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [refusedNames, setRefusedNames] = useState<string[]>([]);
  const [configurationError, setConfigurationError] = useState<string | undefined>();
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [isValidating, setIsValidating] = useState(false);
  const takenNames = [...(pipelines.data ?? []).map((item) => item.name), ...refusedNames];
  const nameError = isCreate && hasSubmitted ? validateName(name, takenNames) : undefined;
  const emptyError =
    hasSubmitted && configuration.trim() === '' ? 'Enter the pipeline configuration.' : undefined;
  const pipelineName = pipeline?.name ?? name;

  function changeConfiguration(value: string): void {
    setConfiguration(value);
    setConfigurationError(undefined);
    setValidation(null);
  }

  async function validate(): Promise<void> {
    if (configuration.trim() === '') {
      setHasSubmitted(true);
      return;
    }
    setIsValidating(true);
    try {
      const errors = [
        ...(await telemetryApi.validatePipeline(configuration)),
        ...unknownSinkErrors(configuration),
      ];
      setValidation(errors.length === 0 ? { kind: 'valid' } : { kind: 'invalid', errors });
    } catch (error) {
      reportError(error as ApiError, 'Failed to validate the pipeline configuration');
    } finally {
      setIsValidating(false);
    }
  }

  function failed(error: ApiError): void {
    if (isCreate && error.status === HTTP_CONFLICT) {
      setRefusedNames((current) => [...current, name]);
      return;
    }
    if (error.status === HTTP_BAD_REQUEST && error.code === 'ValidationException') {
      setConfigurationError(error.message);
      return;
    }
    if (reloadAfter(error)) return;
    reportError(error, `Failed to ${isCreate ? 'create' : 'update'} pipeline ${pipelineName}`);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if ((isCreate && validateName(name, takenNames)) || configuration.trim() === '') return;
    // The emulator saves any sink name, so an unknown one is refused before anything is sent
    const sinkErrors = unknownSinkErrors(configuration);
    if (sinkErrors.length > 0) {
      setValidation({ kind: 'invalid', errors: sinkErrors });
      return;
    }
    const onSuccess = () => {
      notify({
        type: 'success',
        content: `Pipeline ${pipelineName} was ${isCreate ? 'created' : 'updated'}.`,
      });
      navigate(PIPELINES_TAB_PATH);
    };
    if (isCreate) {
      createPipeline.mutate({ name, configuration }, { onSuccess, onError: failed });
      return;
    }
    const loaded = state?.configuration ?? '';
    if (configuration === loaded) {
      navigate(PIPELINES_TAB_PATH);
      return;
    }
    updatePipeline.mutate({ configuration, loaded }, { onSuccess, onError: failed });
  }

  const status = pipeline ? pipelineStatus(pipeline.status) : null;

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description="A pipeline reads telemetry from a source, changes it with processors and delivers it to destinations."
          >
            {isCreate ? 'Create pipeline' : `Edit ${pipelineName}`}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={isCreate ? 'Create pipeline' : 'Save changes'}
            isSubmitting={createPipeline.isPending || updatePipeline.isPending}
            onCancel={() => navigate(PIPELINES_TAB_PATH)}
          />
        }
      >
        <SpaceBetween size="l">
          {isCreate ? (
            <Container header={<Header variant="h2">Pipeline details</Header>}>
              <FormField
                label="Pipeline name"
                constraintText="3 to 28 lowercase letters, numbers and hyphens, starting with a letter."
                errorText={nameError}
              >
                <Input value={name} onChange={({ detail }) => setName(detail.value)} />
              </FormField>
            </Container>
          ) : (
            status && (
              <SpaceBetween size="xxs">
                <Box>
                  Status: <StatusIndicator type={status.type}>{status.label}</StatusIndicator>
                  {pipeline.statusReason === null ? null : ` - ${pipeline.statusReason}`}
                </Box>
                {pipeline.lastRefreshed !== null && (
                  <Box>
                    Last refreshed: {formatDateTime(pipeline.lastRefreshed)}
                    {pipeline.sourceProgress === null
                      ? null
                      : ` - ${pipeline.sourceProgress.active} of ${pipeline.sourceProgress.total} sources active`}
                  </Box>
                )}
              </SpaceBetween>
            )
          )}
          <Container
            header={
              <Header
                variant="h2"
                description="The pipeline definition in YAML or JSON: a source, optional processors and one or more sinks."
                actions={
                  <Button formAction="none" loading={isValidating} onClick={() => void validate()}>
                    Validate
                  </Button>
                }
              >
                Pipeline configuration
              </Header>
            }
          >
            <SpaceBetween size="m">
              <FormField stretch errorText={configurationError ?? emptyError}>
                <JsonEditor
                  value={configuration}
                  onChange={changeConfiguration}
                  ariaLabel="Pipeline configuration"
                  language="text"
                  height={EDITOR_HEIGHT}
                />
              </FormField>
              {validation && <ValidationResultAlert result={validation} />}
            </SpaceBetween>
          </Container>
          <PipelineTestPanel configuration={configuration} />
          {hasChanged && (
            <ChangedElsewhereAlert setting="The pipeline">
              Saving again replaces the new configuration.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Create pipeline (built without a capture). */
export function CreatePipelinePage() {
  return <PipelineForm pipeline={null} />;
}

/** Edit pipeline (built without a capture): its configuration; the name stays. */
export function EditPipelinePage() {
  const name = useParams().pipeline ?? '';
  const pipeline = useTelemetryPipeline(name);
  const openedWith = freshData(pipeline);
  if (openedWith) return <PipelineForm pipeline={openedWith} />;
  if (pipeline.error) {
    return isNotFound(pipeline.error) ? (
      <NotFoundState
        title="Pipeline not found"
        message={`The pipeline ${name} does not exist.`}
        backHref={PIPELINES_TAB_PATH}
        backText="View pipelines"
      />
    ) : (
      <ResourceErrorAlert
        error={pipeline.error}
        resourceLabel="pipeline"
        onRetry={() => void pipeline.refetch()}
      />
    );
  }
  return <LoadingState text="Loading pipeline" />;
}
