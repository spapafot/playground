import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { JsonEditor } from '../../../../components/JsonEditor';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { BLUEPRINT_TYPE_OPTIONS } from '../build-assess-format';
import { buildAssessPaths } from '../build-assess-paths';
import { useCreateBlueprint } from '../build-assess-queries';
import type { BlueprintType } from '../build-assess-types';
import { type BlueprintFormValues, schemaTemplate, validateBlueprintForm } from './blueprint-form';
import { NAME_CONSTRAINT } from './project-form';

/** Built without a capture: the name, the modality and the schema JSON. */
export function CreateBlueprintPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createBlueprint = useCreateBlueprint();
  const [values, setValues] = useState<BlueprintFormValues>(() => ({
    name: '',
    type: 'DOCUMENT',
    schema: schemaTemplate(),
  }));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateBlueprintForm(values);
  const shown = hasSubmitted ? errors : null;

  function change(changes: Partial<BlueprintFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (errors.name || errors.schema) return;
    createBlueprint.mutate(values, {
      onSuccess: (blueprint) => {
        notify({ type: 'success', content: `Blueprint ${blueprint.name} created.` });
        navigate(buildAssessPaths.blueprint(blueprint.arn));
      },
      onError: (error) => reportError(error, 'Failed to create blueprint'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create blueprint</Header>}
        actions={
          <FormActions
            submitLabel="Create blueprint"
            isSubmitting={createBlueprint.isPending}
            onCancel={() => navigate(buildAssessPaths.blueprints)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Blueprint details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Blueprint name"
                constraintText={NAME_CONSTRAINT}
                errorText={shown?.name ?? undefined}
              >
                <Input
                  value={values.name}
                  placeholder="Enter a blueprint name"
                  invalid={Boolean(shown?.name)}
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                label="Modality"
                description="A blueprint processes only files of its modality."
              >
                <RadioGroup
                  ariaLabel="Modality"
                  value={values.type}
                  onChange={({ detail }) => change({ type: detail.value as BlueprintType })}
                  items={BLUEPRINT_TYPE_OPTIONS.map((option) => ({
                    value: option.value,
                    label: option.label,
                  }))}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="A JSON schema with a class, a description and the fields to extract."
              >
                Schema
              </Header>
            }
          >
            <JsonEditor
              ariaLabel="Blueprint schema"
              value={values.schema}
              onChange={(schema) => change({ schema })}
              errorText={shown?.schema ?? undefined}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
