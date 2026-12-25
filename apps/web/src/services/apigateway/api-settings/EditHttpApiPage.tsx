import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { apigatewayPaths } from '../apigateway-paths';
import { useHttpApi } from '../apigateway-queries';
import type { HttpApiDetail } from '../apigateway-types';
import { HttpApiNotFound } from '../http-api/HttpApiLayout';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  type ApiSettingsValues,
  hasApiSettingsErrors,
  httpApiSettingsChanges,
  httpApiSettingsValues,
  validateApiSettings,
} from './api-settings-form-model';
import { useUpdateHttpApi } from './api-settings-queries';
import { ApiSettingsFields } from './ApiSettingsFields';

/** `api` is as it was when the form was opened. */
function EditHttpApiForm({ api }: { api: HttpApiDetail }) {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-api-settings-edit-http-api-form');
  const update = useUpdateHttpApi(api.id);
  const [values, setValues] = useState<ApiSettingsValues>(() => httpApiSettingsValues(api));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateApiSettings(values);
  const detailsHref = apigatewayPaths.httpApi(api.id);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasApiSettingsErrors(errors)) return;
    const changes = httpApiSettingsChanges(api, values);
    if (!changes) {
      navigate(detailsHref);
      return;
    }
    update.mutate(changes, {
      onSuccess: () => {
        flash.reportSuccess(`Successfully updated API ${values.name.trim()}.`);
        navigate(detailsHref);
      },
      onError: (error) => flash.reportFailure(error, 'Failed to update the API'),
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
  const query = useHttpApi(apiId);
  const { error, refetch } = query;
  const openedWith = freshData(query);
  // A later read that fails leaves the form and what the user typed
  if (openedWith) {
    return (
      <OpenedForm openedWith={openedWith}>{(api) => <EditHttpApiForm api={api} />}</OpenedForm>
    );
  }
  if (isNotFound(error)) return <HttpApiNotFound apiId={apiId} />;
  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="API" onRetry={() => void refetch()} />;
  }
  return <LoadingState text="Loading API" />;
}
