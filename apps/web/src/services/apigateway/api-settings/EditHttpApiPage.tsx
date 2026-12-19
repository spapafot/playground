import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import { useHttpApi } from '../apigateway-queries';
import type { HttpApiDetail } from '../apigateway-types';
import { HttpApiNotFound } from '../http-api/HttpApiLayout';
import {
  type ApiSettingsValues,
  buildHttpApiSettingsInput,
  hasApiSettingsErrors,
  httpApiSettingsValues,
  validateApiSettings,
} from './api-settings-form-model';
import { useUpdateHttpApi } from './api-settings-queries';
import { ApiSettingsFields } from './ApiSettingsFields';

function EditHttpApiForm({ api }: { api: HttpApiDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const update = useUpdateHttpApi(api.id);
  const [values, setValues] = useState<ApiSettingsValues>(() => httpApiSettingsValues(api));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateApiSettings(values);
  const detailsHref = apigatewayPaths.httpApi(api.id);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasApiSettingsErrors(errors)) return;
    const input = buildHttpApiSettingsInput(values);
    update.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully updated API ${input.name}.` });
        navigate(detailsHref);
      },
      onError: (error) => reportError(error, 'Failed to update the API'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit API {api.name}</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={update.isPending}
            onCancel={() => navigate(detailsHref)}
          />
        }
      >
        <Container header={<Header variant="h2">API details</Header>}>
          <SpaceBetween size="l">
            <ApiSettingsFields
              values={values}
              errors={hasSubmitted ? errors : {}}
              onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
            />
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

/** Built without a capture: the name, description, IP address type and default endpoint. */
export function EditHttpApiPage() {
  const apiId = useParams().apiId ?? '';
  const { data: api, error, refetch } = useHttpApi(apiId);
  if (isNotFound(error)) return <HttpApiNotFound apiId={apiId} />;
  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="API" onRetry={() => void refetch()} />;
  }
  if (!api) return <LoadingState text="Loading API" />;
  return <EditHttpApiForm api={api} />;
}
