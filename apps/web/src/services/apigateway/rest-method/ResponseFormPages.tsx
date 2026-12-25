import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { NotFoundState } from '../../../components/NotFoundState';
import { useFormFlash } from '../../../shell/use-form-flash';
import { CONTENT_HANDLING_OPTIONS, type ContentHandlingChoice } from './integration-request-model';
import { type LoadedMethod, MethodLoader, methodTabHref } from './MethodLoader';
import {
  buildIntegrationResponseInput,
  buildMethodResponseInput,
  hasResponseErrors,
  integrationResponseChanges,
  type IntegrationResponseValues,
  integrationResponseValuesFrom,
  methodResponseChanges,
  type MethodResponseValues,
  methodResponseValuesFrom,
  selectionPatternLabel,
  validateIntegrationResponse,
  validateMethodResponse,
} from './response-models';
import {
  useCreateIntegrationResponse,
  useCreateMethodResponse,
  useUpdateIntegrationResponse,
  useUpdateMethodResponse,
} from './rest-method-queries';
import {
  MappingRowsEditor,
  ModelRowsEditor,
  NameRowsEditor,
  TemplateRowsEditor,
} from './RowEditors';

function MethodResponseForm({ methodKey, method, path }: LoadedMethod) {
  const { statusCode } = useParams();
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-rest-method-method-response-form');
  const existing =
    statusCode === undefined
      ? null
      : (method.methodResponses.find((response) => response.statusCode === statusCode) ?? null);
  const createResponse = useCreateMethodResponse(methodKey);
  const updateResponse = useUpdateMethodResponse(methodKey);
  const [opened] = useState<MethodResponseValues>(() => methodResponseValuesFrom(existing));
  const [values, setValues] = useState(opened);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const returnHref = methodTabHref(methodKey, 'method-response');

  if (statusCode !== undefined && !existing) {
    return (
      <NotFoundState
        title="Response not found"
        message={`The ${methodKey.httpMethod} method of ${path} has no method response for status code ${statusCode}.`}
        backHref={returnHref}
        backText="Back to the method"
      />
    );
  }
  const takenCodes =
    statusCode === undefined ? method.methodResponses.map((response) => response.statusCode) : [];
  const errors = validateMethodResponse(values, takenCodes);
  const shownErrors = hasSubmitted ? errors : { headers: [], models: [] };

  function change(changes: Partial<MethodResponseValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasResponseErrors(errors)) return;
    const code = values.statusCode.trim();
    const input = buildMethodResponseInput(values);
    if (!existing) {
      createResponse.mutate(
        { statusCode: code, input },
        {
          onSuccess: () => {
            flash.reportSuccess(`Successfully created method response ${code}.`);
            navigate(returnHref);
          },
          onError: (error) => flash.reportFailure(error, 'Failed to create the method response'),
        },
      );
      return;
    }
    const changes = methodResponseChanges(buildMethodResponseInput(opened), input);
    if (!changes) {
      navigate(returnHref);
      return;
    }
    updateResponse.mutate(
      { statusCode: code, input: changes },
      {
        onSuccess: () => {
          flash.reportSuccess(`Successfully updated method response ${code}.`);
          navigate(returnHref);
        },
        onError: (error) => flash.reportFailure(error, 'Failed to update the method response'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={`${path} - ${methodKey.httpMethod}`}>
            {existing ? `Edit method response ${existing.statusCode}` : 'Create method response'}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={existing ? 'Save' : 'Create response'}
            isSubmitting={createResponse.isPending || updateResponse.isPending}
            onCancel={() => navigate(returnHref)}
          />
        }
      >
        <Container header={<Header variant="h2">Method response details</Header>}>
          <SpaceBetween size="l">
            <FormField label="HTTP status code" errorText={shownErrors.statusCode}>
              <Input
                value={values.statusCode}
                placeholder="200"
                inputMode="numeric"
                disabled={existing !== null}
                ariaLabel="HTTP status code"
                onChange={({ detail }) => change({ statusCode: detail.value })}
              />
            </FormField>
            <FormField label="Response headers">
              <NameRowsEditor
                rows={values.headers}
                errors={shownErrors.headers}
                onChange={(headers) => change({ headers })}
                addLabel="Add header"
                empty="No response headers"
                nameLabel="Header name"
                createRow={() => ({ name: '', required: false })}
              />
            </FormField>
            <FormField label="Response body">
              <ModelRowsEditor
                apiId={methodKey.apiId}
                rows={values.models}
                errors={shownErrors.models}
                onChange={(models) => change({ models })}
                addLabel="Add model"
                empty="No response body models"
              />
            </FormField>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

function IntegrationResponseForm({ methodKey, method, path }: LoadedMethod) {
  const { statusCode } = useParams();
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-rest-method-integration-response-form');
  const existing =
    statusCode === undefined
      ? null
      : (method.integrationResponses.find((response) => response.statusCode === statusCode) ??
        null);
  const createResponse = useCreateIntegrationResponse(methodKey);
  const updateResponse = useUpdateIntegrationResponse(methodKey);
  const [opened] = useState<IntegrationResponseValues>(() =>
    integrationResponseValuesFrom(existing),
  );
  const [values, setValues] = useState(opened);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const returnHref = methodTabHref(methodKey, 'integration-response');

  if (statusCode !== undefined && !existing) {
    return (
      <NotFoundState
        title="Response not found"
        message={`The ${methodKey.httpMethod} method of ${path} has no integration response for status code ${statusCode}.`}
        backHref={returnHref}
        backText="Back to the method"
      />
    );
  }
  const takenCodes =
    statusCode === undefined
      ? method.integrationResponses.map((response) => response.statusCode)
      : [];
  const errors = validateIntegrationResponse(values, takenCodes);
  const shownErrors = hasSubmitted ? errors : { headerMappings: [], templates: [] };
  const statusOptions = method.methodResponses.map((response) => ({
    value: response.statusCode,
    label: response.statusCode,
    disabled: takenCodes.includes(response.statusCode),
  }));
  const patternLabel = selectionPatternLabel(method.integration?.kind);

  function change(changes: Partial<IntegrationResponseValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasResponseErrors(errors)) return;
    const code = values.statusCode;
    const input = buildIntegrationResponseInput(values);
    if (!existing) {
      createResponse.mutate(
        { statusCode: code, input },
        {
          onSuccess: () => {
            flash.reportSuccess(`Successfully created integration response ${code}.`);
            navigate(returnHref);
          },
          onError: (error) =>
            flash.reportFailure(error, 'Failed to create the integration response'),
        },
      );
      return;
    }
    const changes = integrationResponseChanges(buildIntegrationResponseInput(opened), input);
    if (!changes) {
      navigate(returnHref);
      return;
    }
    updateResponse.mutate(
      { statusCode: code, input: changes },
      {
        onSuccess: () => {
          flash.reportSuccess(`Successfully updated integration response ${code}.`);
          navigate(returnHref);
        },
        onError: (error) => flash.reportFailure(error, 'Failed to update the integration response'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={`${path} - ${methodKey.httpMethod}`}>
            {existing
              ? `Edit integration response ${existing.statusCode}`
              : 'Create integration response'}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={existing ? 'Save' : 'Create response'}
            isSubmitting={createResponse.isPending || updateResponse.isPending}
            onCancel={() => navigate(returnHref)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Integration response details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Method response status code"
                description="Integration responses answer through one of the method's responses."
                errorText={shownErrors.statusCode}
              >
                <Select
                  selectedOption={
                    values.statusCode
                      ? { value: values.statusCode, label: values.statusCode }
                      : null
                  }
                  options={statusOptions}
                  placeholder="Choose a status code"
                  disabled={existing !== null}
                  empty="Create a method response first."
                  ariaLabel="Method response status code"
                  onChange={({ detail }) =>
                    change({ statusCode: detail.selectedOption.value ?? '' })
                  }
                />
              </FormField>
              <FormField
                label={
                  <>
                    {patternLabel} - <i>optional</i>
                  </>
                }
                description="Leave empty for the default response, which answers when no other pattern matches."
                errorText={shownErrors.selectionPattern}
              >
                <Input
                  value={values.selectionPattern}
                  ariaLabel={patternLabel}
                  onChange={({ detail }) => change({ selectionPattern: detail.value })}
                />
              </FormField>
              <FormField label="Content handling">
                <Select
                  selectedOption={
                    CONTENT_HANDLING_OPTIONS.find(
                      (option) => option.value === values.contentHandling,
                    ) ?? null
                  }
                  options={CONTENT_HANDLING_OPTIONS}
                  ariaLabel="Content handling"
                  onChange={({ detail }) =>
                    change({
                      contentHandling: (detail.selectedOption.value ??
                        'PASSTHROUGH') as ContentHandlingChoice,
                    })
                  }
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Header mappings</Header>}>
            <MappingRowsEditor
              rows={values.headerMappings}
              errors={shownErrors.headerMappings}
              onChange={(headerMappings) => change({ headerMappings })}
              addLabel="Add header mapping"
              empty="No header mappings"
              nameLabel="Response header"
              valueLabel="Mapping value"
            />
          </Container>
          <Container header={<Header variant="h2">Mapping templates</Header>}>
            <TemplateRowsEditor
              rows={values.templates}
              errors={shownErrors.templates}
              onChange={(templates) => change({ templates })}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture: Create response and Edit on the Method response tab. */
export function MethodResponseFormPage() {
  return <MethodLoader>{(loaded) => <MethodResponseForm {...loaded} />}</MethodLoader>;
}

/** Built without a capture: Create response and Edit on the Integration response tab. */
export function IntegrationResponseFormPage() {
  return <MethodLoader>{(loaded) => <IntegrationResponseForm {...loaded} />}</MethodLoader>;
}
