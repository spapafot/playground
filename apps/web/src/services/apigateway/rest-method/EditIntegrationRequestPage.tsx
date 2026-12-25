import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { apigatewayKeys } from '../apigateway-queries';
import { useFormFlash } from '../../../shell/use-form-flash';
import { isProxyChoice } from './integration-form-model';
import { IntegrationFields } from './IntegrationFields';
import {
  CONTENT_HANDLING_OPTIONS,
  type ContentHandlingChoice,
  describeBackend,
  hasIntegrationRequestErrors,
  integrationBackendOf,
  integrationRequestChanges,
  integrationRequestErrors,
  type IntegrationRequestErrors,
  type IntegrationRequestValues,
  integrationRequestValuesFrom,
  MAPPING_LOCATIONS,
  MAX_TIMEOUT_MS,
  PASSTHROUGH_OPTIONS,
  withStoredRole,
} from './integration-request-model';
import { type LoadedMethod, MethodLoader, methodTabHref } from './MethodLoader';
import { useUpdateIntegrationRequest } from './rest-method-queries';
import type { PassthroughBehavior } from './rest-method-types';
import { MappingRowsEditor, TemplateRowsEditor } from './RowEditors';

const NO_ERRORS: IntegrationRequestErrors = {
  path: [],
  querystring: [],
  header: [],
  templates: [],
};

function EditIntegrationRequestForm({ methodKey, method, path }: LoadedMethod) {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-rest-method-edit-integration-request-form');
  const save = useUpdateIntegrationRequest(methodKey);
  const {
    state: stored,
    hasChanged,
    reloadAfter,
  } = useLoadedState(
    apigatewayKeys.restMethod(methodKey.apiId, methodKey.resourceId, methodKey.httpMethod),
    method,
  );
  const storedBackend = stored.integration && integrationBackendOf(stored.integration);
  const [opened] = useState<IntegrationRequestValues>(() => integrationRequestValuesFrom(method));
  const [values, setValues] = useState(opened);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = integrationRequestErrors(opened, values);
  const shownErrors = hasSubmitted ? errors : NO_ERRORS;
  const proxy = isProxyChoice(values);
  const returnHref = methodTabHref(methodKey, 'integration-request');

  function change(changes: Partial<IntegrationRequestValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasIntegrationRequestErrors(errors)) return;
    const changes = integrationRequestChanges(method, values);
    if (!changes) {
      navigate(returnHref);
      return;
    }
    const input = changes.integration ? { ...changes, loaded: storedBackend } : changes;
    save.mutate(input, {
      onSuccess: () => {
        flash.reportSuccess(
          `Successfully updated the integration request of ${methodKey.httpMethod} ${path}.`,
        );
        navigate(returnHref);
      },
      onError: (error) => {
        const isReloaded = reloadAfter(error, ({ integration }) =>
          setValues((current) => withStoredRole(current, stored.integration, integration)),
        );
        if (!isReloaded) {
          flash.reportFailure(error, 'Failed to update the integration request');
        }
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={`${path} - ${methodKey.httpMethod}`}>
            Edit integration request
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
          <Container header={<Header variant="h2">Integration request settings</Header>}>
            <SpaceBetween size="l">
              <IntegrationFields values={values} errors={shownErrors} onChange={change} />
              <FormField
                label="Integration timeout"
                description={`From 50 to ${MAX_TIMEOUT_MS} milliseconds.`}
                errorText={shownErrors.timeoutMs}
              >
                <Input
                  value={values.timeoutMs}
                  type="number"
                  inputMode="numeric"
                  ariaLabel="Integration timeout"
                  onChange={({ detail }) => change({ timeoutMs: detail.value })}
                />
              </FormField>
              {!proxy && (
                <SpaceBetween size="l">
                  <FormField label="Request body passthrough">
                    <RadioGroup
                      value={values.passthroughBehavior}
                      items={PASSTHROUGH_OPTIONS}
                      ariaLabel="Request body passthrough"
                      onChange={({ detail }) =>
                        change({ passthroughBehavior: detail.value as PassthroughBehavior })
                      }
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
              )}
            </SpaceBetween>
          </Container>
          <Container>
            <SpaceBetween size="l">
              {MAPPING_LOCATIONS.map(({ location, title }) => (
                <ExpandableSection
                  key={location}
                  headerText={title}
                  defaultExpanded={values[location].length > 0}
                >
                  <MappingRowsEditor
                    rows={values[location]}
                    errors={shownErrors[location]}
                    onChange={(rows) => change({ [location]: rows })}
                    addLabel="Add parameter"
                    empty="No parameters"
                    nameLabel="Name"
                    valueLabel="Mapped from"
                  />
                </ExpandableSection>
              ))}
              {!proxy && (
                <ExpandableSection
                  headerText="Mapping templates"
                  defaultExpanded={values.templates.length > 0}
                >
                  <TemplateRowsEditor
                    rows={values.templates}
                    errors={shownErrors.templates}
                    onChange={(templates) => change({ templates })}
                  />
                </ExpandableSection>
              )}
            </SpaceBetween>
          </Container>
          {hasChanged && (
            <ChangedElsewhereAlert setting="The integration of this method">
              {stored.integration
                ? `It is now: ${describeBackend(stored.integration)}. Saving again replaces it with the settings above.`
                : 'The method has no integration now. Saving again adds yours.'}
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture, from the console's Edit integration request page. */
export function EditIntegrationRequestPage() {
  return <MethodLoader>{(loaded) => <EditIntegrationRequestForm {...loaded} />}</MethodLoader>;
}
