import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { JsonEditor } from '../../../../components/JsonEditor';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { toolsPaths } from '../tools-paths';
import { useCreateConfigurationBundle } from '../tools-queries';
import {
  BUNDLE_NAME_CONSTRAINT,
  type BundleFormValues,
  type ComponentRow,
  EMPTY_CONFIGURATION,
  hasBundleErrors,
  MAX_COMPONENTS,
  toCreateBundleInput,
  validateBundleForm,
} from './bundle-form';

function newRow(key: number): ComponentRow {
  return { key, id: '', configuration: EMPTY_CONFIGURATION };
}

/** Built without a capture. There is no edit: UpdateConfigurationBundle is a stub. */
export function CreateConfigurationBundlePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createBundle = useCreateConfigurationBundle();
  const [values, setValues] = useState<BundleFormValues>({
    name: '',
    description: '',
    commitMessage: '',
    components: [newRow(0)],
  });
  const [nextKey, setNextKey] = useState(1);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateBundleForm(values);
  const shownErrors = hasSubmitted ? errors : null;
  const cancel = () => navigate(toolsPaths.gateways('configuration-bundles'));

  function change(changes: Partial<BundleFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function changeRow(key: number, changes: Partial<ComponentRow>): void {
    setValues((current) => ({
      ...current,
      components: current.components.map((row) => (row.key === key ? { ...row, ...changes } : row)),
    }));
  }

  function addRow(): void {
    setValues((current) => ({ ...current, components: [...current.components, newRow(nextKey)] }));
    setNextKey((key) => key + 1);
  }

  function removeRow(key: number): void {
    setValues((current) => ({
      ...current,
      components: current.components.filter((row) => row.key !== key),
    }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasBundleErrors(errors)) return;
    createBundle.mutate(toCreateBundleInput(values), {
      onSuccess: (bundle) => {
        notify({ type: 'success', content: `Configuration bundle ${bundle.name} created.` });
        navigate(toolsPaths.bundle(bundle.id));
      },
      onError: (error) => reportError(error, 'Failed to create configuration bundle'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create configuration bundle</Header>}
        actions={
          <FormActions
            submitLabel="Create configuration bundle"
            isSubmitting={createBundle.isPending}
            onCancel={cancel}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Configuration bundle details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                constraintText={BUNDLE_NAME_CONSTRAINT}
                errorText={shownErrors?.name ?? undefined}
              >
                <Input
                  value={values.name}
                  placeholder="Enter name"
                  invalid={Boolean(shownErrors?.name)}
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Description - <i>optional</i>
                  </>
                }
                errorText={shownErrors?.description ?? undefined}
              >
                <Textarea
                  value={values.description}
                  placeholder="Enter description"
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Commit message - <i>optional</i>
                  </>
                }
                description="Describes the first version of the bundle."
                errorText={shownErrors?.commitMessage ?? undefined}
              >
                <Input
                  value={values.commitMessage}
                  placeholder="Enter commit message"
                  onChange={({ detail }) => change({ commitMessage: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Each component maps a component identifier ARN to its configuration. The component type is inferred from the ARN."
              >
                Components
              </Header>
            }
          >
            <SpaceBetween size="l">
              {values.components.map((row, index) => (
                <SpaceBetween key={row.key} size="s">
                  <FormField
                    label="Component identifier"
                    errorText={shownErrors?.componentIds[index] ?? undefined}
                    secondaryControl={
                      <Button
                        formAction="none"
                        disabled={values.components.length === 1}
                        ariaLabel={`Remove component ${index + 1}`}
                        onClick={() => removeRow(row.key)}
                      >
                        Remove
                      </Button>
                    }
                  >
                    <Input
                      value={row.id}
                      ariaLabel={`Component identifier ${index + 1}`}
                      placeholder="arn:aws:bedrock-agentcore:us-east-1:<account>:gateway/<id>"
                      invalid={Boolean(shownErrors?.componentIds[index])}
                      onChange={({ detail }) => changeRow(row.key, { id: detail.value })}
                    />
                  </FormField>
                  <FormField
                    label="Configuration"
                    errorText={shownErrors?.configurations[index] ?? undefined}
                    stretch
                  >
                    <JsonEditor
                      ariaLabel={`Configuration of component ${index + 1}`}
                      value={row.configuration}
                      onChange={(configuration) => changeRow(row.key, { configuration })}
                      height={160}
                      validate
                    />
                  </FormField>
                </SpaceBetween>
              ))}
              <Button
                formAction="none"
                iconName="add-plus"
                disabled={values.components.length >= MAX_COMPONENTS}
                onClick={addRow}
              >
                Add component
              </Button>
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
