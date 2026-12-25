import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { apigatewayKeys } from '../apigateway-queries';
import type { RestMethodDetail } from '../apigateway-types';
import { useRestAuthorizers } from '../rest-authorizers/rest-authorizers-queries';
import type { RestAuthorizer } from '../rest-authorizers/rest-authorizers-types';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  authorizerOptionValue,
  buildMethodRequestInput,
  formatAuthorizerType,
  formatMethodAuthorization,
  hasMethodRequestErrors,
  isCognitoAuthorization,
  loadedAuthorizationOf,
  methodRequestChanges,
  type MethodRequestValues,
  methodRequestValuesFrom,
  REQUEST_VALIDATOR_OPTIONS,
  validateMethodRequest,
} from './method-request-model';
import { type LoadedMethod, MethodLoader, methodTabHref } from './MethodLoader';
import { useUpdateMethodRequest } from './rest-method-queries';
import { ModelRowsEditor, ParameterRowsEditor } from './RowEditors';

const BASE_AUTHORIZATION_OPTIONS: SelectProps.Option[] = [
  { value: 'NONE', label: 'None' },
  { value: 'AWS_IAM', label: 'AWS IAM' },
];

function authorizationOptions(authorizers: RestAuthorizer[]): SelectProps.Options {
  if (authorizers.length === 0) return BASE_AUTHORIZATION_OPTIONS;
  return [
    ...BASE_AUTHORIZATION_OPTIONS,
    {
      label: 'Authorizers',
      options: authorizers.map((authorizer) => ({
        value: authorizerOptionValue(authorizer.id),
        label: authorizer.name,
        description: formatAuthorizerType(authorizer.type),
      })),
    },
  ];
}

function findOption(options: SelectProps.Options, value: string): SelectProps.Option | null {
  for (const option of options) {
    if ('options' in option) {
      const found = option.options.find((child) => child.value === value);
      if (found) return found;
    } else if (option.value === value) {
      return option;
    }
  }
  return null;
}

/** For a save that was refused: the authorization that is stored now. */
function describeAuthorization(method: RestMethodDetail, authorizers: RestAuthorizer[]): string {
  const scopes = method.authorizationScopes.join(', ');
  const current = formatMethodAuthorization(method, authorizers);
  return scopes ? `It is now ${current} with the scopes ${scopes}.` : `It is now ${current}.`;
}

function EditMethodRequestForm({ methodKey, method, path }: LoadedMethod) {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-rest-method-edit-method-request-form');
  const authorizers = useRestAuthorizers(methodKey.apiId);
  const save = useUpdateMethodRequest(methodKey);
  const {
    state: stored,
    hasChanged,
    reloadAfter,
  } = useLoadedState(
    apigatewayKeys.restMethod(methodKey.apiId, methodKey.resourceId, methodKey.httpMethod),
    method,
  );
  const [opened] = useState<MethodRequestValues>(() => methodRequestValuesFrom(method));
  const [values, setValues] = useState(opened);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const authorizerList = authorizers.data ?? [];
  const errors = validateMethodRequest(values, authorizerList);
  const shownErrors = hasSubmitted ? errors : { queryParameters: [], headers: [], requestBody: [] };
  const options = authorizationOptions(authorizerList);
  const returnHref = methodTabHref(methodKey, 'method-request');

  function change(changes: Partial<MethodRequestValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasMethodRequestErrors(errors)) return;
    const changes = methodRequestChanges(
      buildMethodRequestInput(opened, authorizerList),
      buildMethodRequestInput(values, authorizerList),
      loadedAuthorizationOf(stored),
    );
    if (!changes) {
      navigate(returnHref);
      return;
    }
    save.mutate(changes, {
      onSuccess: () => {
        flash.reportSuccess(
          `Successfully updated the method request of ${methodKey.httpMethod} ${path}.`,
        );
        navigate(returnHref);
      },
      onError: (error) => {
        if (!reloadAfter(error)) flash.reportFailure(error, 'Failed to update the method request');
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={`${path} - ${methodKey.httpMethod}`}>
            Edit method request
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={save.isPending}
            onCancel={() => navigate(returnHref)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Method request settings</Header>}>
            <SpaceBetween size="l">
              <FormField label="Authorization" errorText={shownErrors.authorization}>
                <Select
                  selectedOption={findOption(options, values.authorization)}
                  options={options}
                  ariaLabel="Authorization"
                  statusType={authorizers.isPending ? 'loading' : 'finished'}
                  loadingText="Loading authorizers"
                  onChange={({ detail }) =>
                    change({ authorization: detail.selectedOption.value ?? 'NONE' })
                  }
                />
              </FormField>
              {isCognitoAuthorization(values.authorization, authorizerList) && (
                <FormField
                  label={
                    <>
                      Authorization scopes - <i>optional</i>
                    </>
                  }
                  description="OAuth scopes the access token must have, separated by spaces. Without scopes the method accepts ID tokens."
                >
                  <Input
                    value={values.authorizationScopes}
                    placeholder="email openid"
                    ariaLabel="Authorization scopes"
                    onChange={({ detail }) => change({ authorizationScopes: detail.value })}
                  />
                </FormField>
              )}
              <FormField label="Request validator">
                <Select
                  selectedOption={
                    REQUEST_VALIDATOR_OPTIONS.find(
                      (option) => option.value === values.requestValidator,
                    ) ?? null
                  }
                  options={REQUEST_VALIDATOR_OPTIONS}
                  ariaLabel="Request validator"
                  onChange={({ detail }) =>
                    change({
                      requestValidator: (detail.selectedOption.value ??
                        'NONE') as MethodRequestValues['requestValidator'],
                    })
                  }
                />
              </FormField>
              <Checkbox
                checked={values.apiKeyRequired}
                onChange={({ detail }) => change({ apiKeyRequired: detail.checked })}
              >
                API key required
              </Checkbox>
              <FormField
                label={
                  <>
                    Operation name - <i>optional</i>
                  </>
                }
                errorText={shownErrors.operationName}
              >
                <Input
                  value={values.operationName}
                  placeholder="GetPets"
                  ariaLabel="Operation name"
                  onChange={({ detail }) => change({ operationName: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container>
            <SpaceBetween size="l">
              <ExpandableSection
                headerText="URL query string parameters"
                defaultExpanded={values.queryParameters.length > 0}
              >
                <ParameterRowsEditor
                  rows={values.queryParameters}
                  errors={shownErrors.queryParameters}
                  onChange={(queryParameters) => change({ queryParameters })}
                  addLabel="Add query string"
                  empty="No query string parameters"
                  nameLabel="Name"
                />
              </ExpandableSection>
              <ExpandableSection
                headerText="HTTP request headers"
                defaultExpanded={values.headers.length > 0}
              >
                <ParameterRowsEditor
                  rows={values.headers}
                  errors={shownErrors.headers}
                  onChange={(headers) => change({ headers })}
                  addLabel="Add header"
                  empty="No request headers"
                  nameLabel="Header name"
                />
              </ExpandableSection>
              <ExpandableSection
                headerText="Request body"
                defaultExpanded={values.requestBody.length > 0}
              >
                <ModelRowsEditor
                  apiId={methodKey.apiId}
                  rows={values.requestBody}
                  errors={shownErrors.requestBody}
                  onChange={(requestBody) => change({ requestBody })}
                  addLabel="Add model"
                  empty="No request body models"
                />
              </ExpandableSection>
            </SpaceBetween>
          </Container>
          {hasChanged && (
            <ChangedElsewhereAlert setting="The authorization of this method">
              {describeAuthorization(stored, authorizerList)} Saving again replaces it with the
              authorization above.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture, from the console's Edit method request page. */
export function EditMethodRequestPage() {
  return <MethodLoader>{(loaded) => <EditMethodRequestForm {...loaded} />}</MethodLoader>;
}
