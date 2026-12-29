import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { DialogError } from '../../../components/DialogError';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import type { FieldTexts } from '../../../utils/edited-form';
import { healthCheckKeys, useHealthCheck, useUpdateHealthCheck } from '../health-checks-queries';
import { route53Paths } from '../route53-paths';
import type { HealthCheck } from '../route53-types';
import { HEALTH_CHECKER_REGIONS, healthCheckName } from './health-check-format';
import {
  type HealthCheckValues,
  reapplyHealthCheck,
  toHealthCheckEdit,
  toHealthCheckValues,
  validateHealthCheck,
} from './health-check-form';
import { HealthCheckFields } from './HealthCheckFields';
import { HealthCheckNotFound } from './HealthCheckNotFound';

/** For the alert that names what a save replaces, when somebody else changed the same field. */
function describeValues(values: HealthCheckValues): FieldTexts {
  return {
    Name: values.name,
    Endpoint: values.endpoint,
    'Host name': values.hostName,
    'Search string': values.searchString,
    'Failure threshold': values.failureThreshold,
    'Health checker Regions': values.regions
      .map((region) => HEALTH_CHECKER_REGIONS[region] ?? region)
      .join(', '),
    'Health checks to monitor': values.childIds.join(', '),
    'CloudWatch alarm': values.alarmName ?? '',
  };
}

function EditHealthCheckForm({ openedWith }: { openedWith: HealthCheck }) {
  const { id } = openedWith;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateHealthCheck = useUpdateHealthCheck(id);
  const { state, opened, values, change, hasChanged, replaced, reloadAfter } = useEditForm(
    healthCheckKeys.healthCheck(id),
    openedWith,
    toHealthCheckValues,
    { reapply: reapplyHealthCheck, describe: describeValues },
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const failure = saveFailure(updateHealthCheck.error, 'Failed to update health check');
  const currentErrors = validateHealthCheck(values, opened);
  const path = route53Paths.healthCheck(id);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.keys(currentErrors).length > 0) return;
    const { edited, loaded } = toHealthCheckEdit(state, opened, values);
    if (isSameValue(edited, loaded)) {
      navigate(path);
      return;
    }
    updateHealthCheck.mutate(
      { edited, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Health check ${edited.name ?? id} was updated.` });
          navigate(path);
        },
        onError: (error) => reloadAfter(error),
      },
    );
  }

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Edit health check" />}>
          Edit {healthCheckName(state)}
        </Header>
      }
    >
      <form onSubmit={submit} noValidate>
        <Form
          actions={
            <FormActions
              submitLabel="Save changes"
              isSubmitting={updateHealthCheck.isPending}
              onCancel={() => navigate(path)}
            />
          }
        >
          <SpaceBetween size="l">
            <HealthCheckFields
              values={values}
              errors={hasSubmitted ? currentErrors : {}}
              onChange={change}
              editedId={id}
            />
            {failure && <DialogError error={failure} />}
            {hasChanged && <ChangedFieldsAlert setting="The health check" replaced={replaced} />}
          </SpaceBetween>
        </Form>
      </form>
    </ContentLayout>
  );
}

/** Built without a capture. */
export function EditHealthCheckPage() {
  const { healthCheckId = '' } = useParams();
  const query = useHealthCheck(healthCheckId);
  const openedWith = freshData(query);

  if (isNotFound(query.error)) return <HealthCheckNotFound healthCheckId={healthCheckId} />;
  if (query.error && !openedWith) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel="health check"
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (!openedWith) return <LoadingState text="Loading health check" />;
  return <EditHealthCheckForm openedWith={openedWith} />;
}
