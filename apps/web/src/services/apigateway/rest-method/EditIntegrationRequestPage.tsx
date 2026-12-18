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

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { isProxyChoice } from './integration-form-model';
import { IntegrationFields } from './IntegrationFields';
import {
  buildIntegrationRequestInput,
  CONTENT_HANDLING_OPTIONS,
  type ContentHandlingChoice,
  hasIntegrationRequestErrors,
  type IntegrationRequestErrors,
  type IntegrationRequestValues,
  integrationRequestValuesFrom,
  MAPPING_LOCATIONS,
  MAX_TIMEOUT_MS,
  PASSTHROUGH_OPTIONS,
  validateIntegrationRequest,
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
  const { notify } = useNotifications();
  const reportError = useReportError();
  const save = useUpdateIntegrationRequest(methodKey);
  const [values, setValues] = useState<IntegrationRequestValues>(() =>
    integrationRequestValuesFrom(method),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateIntegrationRequest(values);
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
    save.mutate(buildIntegrationRequestInput(values), {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully updated the integration request of ${methodKey.httpMethod} ${path}.`,
        });
        navigate(returnHref);
      },
      onError: (error) => reportError(error, 'Failed to update the integration request'),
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
                <>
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
                </>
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
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture, from the console's Edit integration request page. */
export function EditIntegrationRequestPage() {
  return <MethodLoader>{(loaded) => <EditIntegrationRequestForm {...loaded} />}</MethodLoader>;
}
