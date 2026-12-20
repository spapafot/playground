import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { suggestRoleName } from '../../../components/service-role';
import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  createMetricStreamValues,
  hasErrors,
  METRIC_STREAM_ROLE_PREFIX,
  toCreateMetricStreamInput,
  ROLE_NAME_TAKEN_CODE,
  validateMetricStream,
  type MetricStreamFormValues,
  type RefusedValues,
} from './metric-stream-model';
import { metricStreamPaths } from './metric-stream-paths';
import { MetricStreamFormFields } from './MetricStreamFormFields';
import { useCreateMetricStream, useMetricStreams } from './metric-streams-queries';

const HTTP_CONFLICT = 409;
/** The code the API answers for a taken stream name. */
const STREAM_EXISTS_CODE = 'ResourceAlreadyExistsException';

/** Create metric stream (built without a capture, from the PutMetricStream settings). */
export function CreateMetricStreamPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const streams = useMetricStreams();
  const createStream = useCreateMetricStream();
  const [defaultRoleName] = useState(() => suggestRoleName(METRIC_STREAM_ROLE_PREFIX));
  const [values, setValues] = useState<MetricStreamFormValues>(() =>
    createMetricStreamValues(defaultRoleName),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [refused, setRefused] = useState<RefusedValues>({ names: [], roleNames: [] });
  const validationOptions = {
    isCreate: true,
    existingNames: (streams.data ?? []).map((stream) => stream.name),
    refused,
  };
  const errors = hasSubmitted ? validateMetricStream(values, validationOptions) : {};

  function change(changes: Partial<MetricStreamFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function refuse(error: ApiError, input: { name: string; roleName: string | null }): boolean {
    if (error.status === HTTP_CONFLICT && error.code === STREAM_EXISTS_CODE) {
      setRefused((current) => ({ ...current, names: [...current.names, input.name] }));
      return true;
    }
    if (error.code !== ROLE_NAME_TAKEN_CODE || input.roleName === null) return false;
    const roleName = input.roleName;
    setRefused((current) => ({ ...current, roleNames: [...current.roleNames, roleName] }));
    return true;
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(validateMetricStream(values, validationOptions))) return;
    const input = toCreateMetricStreamInput(values);
    const roleName = values.role.mode === 'new' ? values.role.roleName : null;
    createStream.mutate(input, {
      onSuccess: (stream) => {
        notify({ type: 'success', content: `Metric stream ${stream.name} was created.` });
        navigate(metricStreamPaths.stream(stream.name));
      },
      onError: (error) => {
        if (refuse(error, { name: input.name, roleName })) return;
        reportError(error, `Failed to create metric stream ${input.name}`);
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description="Continuously stream CloudWatch metrics to an Amazon Data Firehose stream."
          >
            Create metric stream
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create metric stream"
            isSubmitting={createStream.isPending}
            onCancel={() => navigate(metricStreamPaths.list)}
          />
        }
      >
        <MetricStreamFormFields
          values={values}
          onChange={change}
          errors={errors}
          isCreate
          defaultRoleName={defaultRoleName}
        />
      </Form>
    </form>
  );
}
