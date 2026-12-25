import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { suggestRoleName } from '../../../components/service-role';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import {
  describeMetricStream,
  hasErrors,
  METRIC_STREAM_ROLE_PREFIX,
  reapplyMetricStreamEdits,
  toMetricStreamSettings,
  toMetricStreamValues,
  ROLE_NAME_TAKEN_CODE,
  validateMetricStream,
  type RefusedValues,
} from './metric-stream-model';
import { metricStreamPaths } from './metric-stream-paths';
import { MetricStreamFormFields } from './MetricStreamFormFields';
import { MetricStreamNotFound } from './MetricStreamNotFound';
import type { MetricStreamDetail } from './metric-streams-types';
import {
  metricStreamsQueryKeys,
  useMetricStream,
  useUpdateMetricStream,
} from './metric-streams-queries';

/** Edit metric stream (built without a capture): every setting but the name and the tags. */
export function EditMetricStreamPage() {
  const { name = '' } = useParams();
  const stream = useMetricStream(name);
  const openedWith = freshData(stream);

  if (openedWith) return <EditMetricStreamForm stream={openedWith} />;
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
  return <LoadingState text="Loading metric stream" />;
}

function EditMetricStreamForm({ stream }: { stream: MetricStreamDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateStream = useUpdateMetricStream(stream.name);
  const [defaultRoleName] = useState(() => suggestRoleName(METRIC_STREAM_ROLE_PREFIX));
  const { values, opened, change, hasChanged, replaced, reloadAfter } = useEditForm(
    metricStreamsQueryKeys.stream(stream.name),
    stream,
    toMetricStreamValues,
    { reapply: reapplyMetricStreamEdits, describe: describeMetricStream },
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [refused, setRefused] = useState<RefusedValues>({ names: [], roleNames: [] });
  const validationOptions = { isCreate: false, existingNames: [], refused };
  const errors = hasSubmitted ? validateMetricStream(values, validationOptions) : {};
  const detailPath = metricStreamPaths.stream(stream.name);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(validateMetricStream(values, validationOptions))) return;
    const role = values.role;
    const edit = {
      settings: toMetricStreamSettings(values),
      loaded: toMetricStreamSettings(opened),
    };
    if (isSameValue(edit.settings, edit.loaded)) {
      navigate(detailPath);
      return;
    }
    updateStream.mutate(edit, {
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
        if (reloadAfter(error)) return;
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
        <SpaceBetween size="l">
          <MetricStreamFormFields
            values={values}
            onChange={change}
            errors={errors}
            isCreate={false}
            defaultRoleName={defaultRoleName}
          />
          {hasChanged && <ChangedFieldsAlert setting="The metric stream" replaced={replaced} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}
