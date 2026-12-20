import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { suggestRoleName } from '../../../components/service-role';
import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  hasErrors,
  METRIC_STREAM_ROLE_PREFIX,
  toMetricStreamSettings,
  toMetricStreamValues,
  ROLE_NAME_TAKEN_CODE,
  validateMetricStream,
  type MetricStreamFormValues,
  type RefusedValues,
} from './metric-stream-model';
import { metricStreamPaths } from './metric-stream-paths';
import { MetricStreamFormFields } from './MetricStreamFormFields';
import { MetricStreamNotFound } from './MetricStreamNotFound';
import type { MetricStreamDetail } from './metric-streams-types';
import { useMetricStream, useUpdateMetricStream } from './metric-streams-queries';

/** Edit metric stream (built without a capture): every setting but the name and the tags. */
export function EditMetricStreamPage() {
  const { name = '' } = useParams();
  const stream = useMetricStream(name);

  if (isNotFound(stream.error)) return <MetricStreamNotFound name={name} />;
  if (stream.error) {
    return (
      <ResourceErrorAlert
        error={stream.error}
        resourceLabel="metric stream"
        onRetry={() => void stream.refetch()}
      />
    );
  }
  if (!stream.data) return <LoadingState text="Loading metric stream" />;
  return <EditMetricStreamForm stream={stream.data} />;
}

function EditMetricStreamForm({ stream }: { stream: MetricStreamDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateStream = useUpdateMetricStream(stream.name);
  const [defaultRoleName] = useState(() => suggestRoleName(METRIC_STREAM_ROLE_PREFIX));
  const [values, setValues] = useState<MetricStreamFormValues>(() => toMetricStreamValues(stream));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [refused, setRefused] = useState<RefusedValues>({ names: [], roleNames: [] });
  const validationOptions = { isCreate: false, existingNames: [], refused };
  const errors = hasSubmitted ? validateMetricStream(values, validationOptions) : {};
  const detailPath = metricStreamPaths.stream(stream.name);

  function change(changes: Partial<MetricStreamFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(validateMetricStream(values, validationOptions))) return;
    const role = values.role;
    updateStream.mutate(toMetricStreamSettings(values), {
      onSuccess: () => {
        notify({ type: 'success', content: `Metric stream ${stream.name} was updated.` });
        navigate(detailPath);
      },
      onError: (error) => {
        if (error.code === ROLE_NAME_TAKEN_CODE && role.mode === 'new') {
          setRefused((current) => ({
            ...current,
            roleNames: [...current.roleNames, role.roleName],
          }));
          return;
        }
        reportError(error, `Failed to update metric stream ${stream.name}`);
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit {stream.name}</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateStream.isPending}
            onCancel={() => navigate(detailPath)}
          />
        }
      >
        <MetricStreamFormFields
          values={values}
          onChange={change}
          errors={errors}
          isCreate={false}
          defaultRoleName={defaultRoleName}
        />
      </Form>
    </form>
  );
}
