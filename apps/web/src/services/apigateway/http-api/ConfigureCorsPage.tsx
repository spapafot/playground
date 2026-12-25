import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { apigatewayPaths } from '../apigateway-paths';
import { useHttpApi, useUpdateCors } from '../apigateway-queries';
import type { HttpApiDetail } from '../apigateway-types';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  CORS_METHODS,
  corsChanges,
  type CorsFormValues,
  toCorsFormValues,
  validateCorsForm,
} from './cors-form';
import { HttpApiNotFound } from './HttpApiLayout';

const LIST_ROWS = 3;
const METHOD_OPTIONS = CORS_METHODS.map((method) => ({
  value: method,
  label: method,
  description: method === '*' ? 'Every method' : undefined,
}));

/** `api` is as it was when the form was opened. */
function CorsForm({ api }: { api: HttpApiDetail }) {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-http-api-cors-form');
  const updateCors = useUpdateCors(api.id);
  const [values, setValues] = useState<CorsFormValues>(() => toCorsFormValues(api.cors));
  const [showsErrors, setShowsErrors] = useState(false);
  const errors = showsErrors ? validateCorsForm(values) : {};
  const corsPath = apigatewayPaths.httpCors(api.id);

  function change(update: Partial<CorsFormValues>): void {
    setValues((current) => ({ ...current, ...update }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowsErrors(true);
    if (Object.keys(validateCorsForm(values)).length > 0) return;
    const changes = corsChanges(api.cors, values);
    if (!changes) {
      navigate(corsPath);
      return;
    }
    updateCors.mutate(changes, {
      onSuccess: () => {
        flash.reportSuccess(`Successfully configured CORS for ${api.name}.`);
        navigate(corsPath);
      },
      onError: (error) => flash.reportFailure(error, 'Failed to configure CORS'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Configure CORS</Header>}
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={updateCors.isPending}
            onCancel={() => navigate(corsPath)}
          />
        }
      >
        <Container
          header={
            <Header
              variant="h2"
              info={<InfoLink topic="Configure CORS" />}
              description="API Gateway answers preflight requests and adds these headers to the answers of every route. Enter one value per line."
            >
              Configure CORS
            </Header>
          }
        >
          <ColumnLayout columns={2}>
            <FormField
              label="Access-Control-Allow-Origin"
              constraintText="For example https://example.com, or * for every origin."
              errorText={errors.allowOrigins}
            >
              <Textarea
                value={values.allowOrigins}
                rows={LIST_ROWS}
                placeholder="https://example.com"
                ariaLabel="Access-Control-Allow-Origin"
                onChange={({ detail }) => change({ allowOrigins: detail.value })}
              />
            </FormField>
            <FormField
              label="Access-Control-Allow-Headers"
              constraintText="For example content-type, or * for every header."
            >
              <Textarea
                value={values.allowHeaders}
                rows={LIST_ROWS}
                placeholder="content-type"
                ariaLabel="Access-Control-Allow-Headers"
                onChange={({ detail }) => change({ allowHeaders: detail.value })}
              />
            </FormField>
            <FormField label="Access-Control-Allow-Methods">
              <Multiselect
                selectedOptions={METHOD_OPTIONS.filter((option) =>
                  values.allowMethods.includes(option.value),
                )}
                options={METHOD_OPTIONS}
                placeholder="Choose methods"
                ariaLabel="Access-Control-Allow-Methods"
                onChange={({ detail }) =>
                  change({
                    allowMethods: detail.selectedOptions.flatMap((option) =>
                      option.value ? [option.value] : [],
                    ),
                  })
                }
              />
            </FormField>
            <FormField
              label="Access-Control-Expose-Headers"
              constraintText="Headers that browser scripts may read from an answer."
            >
              <Textarea
                value={values.exposeHeaders}
                rows={LIST_ROWS}
                placeholder="x-request-id"
                ariaLabel="Access-Control-Expose-Headers"
                onChange={({ detail }) => change({ exposeHeaders: detail.value })}
              />
            </FormField>
            <FormField
              label="Access-Control-Max-Age"
              description="Seconds"
              constraintText="How long a browser may cache a preflight answer, from 0 to 86400."
              errorText={errors.maxAge}
            >
              <Input
                type="number"
                inputMode="numeric"
                value={values.maxAge}
                ariaLabel="Access-Control-Max-Age"
                onChange={({ detail }) => change({ maxAge: detail.value })}
              />
            </FormField>
            <FormField label="Access-Control-Allow-Credentials" errorText={errors.allowCredentials}>
              <Toggle
                checked={values.allowCredentials}
                ariaLabel="Access-Control-Allow-Credentials"
                onChange={({ detail }) => change({ allowCredentials: detail.checked })}
              >
                {values.allowCredentials ? 'YES' : 'NO'}
              </Toggle>
            </FormField>
          </ColumnLayout>
        </Container>
      </Form>
    </form>
  );
}

/** Built without a capture: the console's Configure form was not captured. */
export function ConfigureCorsPage() {
  const apiId = useParams().apiId ?? '';
  const query = useHttpApi(apiId);
  const { error, refetch } = query;
  const openedWith = freshData(query);

  // A later read that fails leaves the form and what the user typed
  if (openedWith) {
    return <OpenedForm openedWith={openedWith}>{(api) => <CorsForm api={api} />}</OpenedForm>;
  }
  if (isNotFound(error)) return <HttpApiNotFound apiId={apiId} />;
  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="API" onRetry={() => void refetch()} />;
  }
  return <LoadingState text="Loading API" />;
}
