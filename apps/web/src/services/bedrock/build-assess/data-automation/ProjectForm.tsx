import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent, type ReactNode } from 'react';

import { FormActions } from '../../../../components/FormActions';
import { arnLastSegment } from '../build-assess-format';
import { useBlueprints } from '../build-assess-queries';
import type { BlueprintSummary } from '../build-assess-types';
import {
  hasProjectFormErrors,
  NAME_CONSTRAINT,
  type ProjectFormValues,
  validateProjectForm,
} from './project-form';
import { StandardOutputFields } from './StandardOutputFields';

interface ProjectFormProps {
  title: string;
  initialValues: ProjectFormValues;
  /** Projects cannot be renamed: the edit form shows the name read-only. */
  nameReadOnly?: boolean;
  submitLabel: string;
  isSubmitting: boolean;
  /** Why the last save failed, above the buttons. */
  saveError?: string;
  /** Shown after a save that was refused because of a change elsewhere. */
  changedAlert?: ReactNode;
  onSubmit: (values: ProjectFormValues) => void;
  onCancel: () => void;
}

function blueprintOptions(
  blueprints: readonly BlueprintSummary[],
  chosenArns: readonly string[],
): MultiselectProps.Option[] {
  const options = blueprints.map((blueprint) => ({
    value: blueprint.arn,
    label: blueprint.name,
    description: blueprint.type ?? undefined,
  }));
  // A chosen blueprint that no longer exists still shows, by its id, so it can be removed
  const missing = chosenArns
    .filter((arn) => !blueprints.some((blueprint) => blueprint.arn === arn))
    .map((arn) => ({ value: arn, label: arnLastSegment(arn) }));
  return [...options, ...missing];
}

/** Create project and Edit project (built without a capture). */
export function ProjectForm({
  title,
  initialValues,
  nameReadOnly = false,
  submitLabel,
  isSubmitting,
  saveError,
  changedAlert,
  onSubmit,
  onCancel,
}: ProjectFormProps) {
  const [values, setValues] = useState<ProjectFormValues>(initialValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { data: blueprints, isPending, error } = useBlueprints();
  const errors = validateProjectForm(values, nameReadOnly ? initialValues : undefined);
  const shown = hasSubmitted ? errors : null;
  const options = blueprintOptions(blueprints ?? [], values.blueprintArns);

  function change(changes: Partial<ProjectFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasProjectFormErrors(errors)) return;
    onSubmit(values);
  }

  const standardOutputError = shown?.granularity || shown?.textFormats;

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">{title}</Header>}
        errorText={standardOutputError ? 'Fix the errors in the Document tab.' : saveError}
        actions={
          <FormActions submitLabel={submitLabel} isSubmitting={isSubmitting} onCancel={onCancel} />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Project details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Project name"
                constraintText={nameReadOnly ? undefined : NAME_CONSTRAINT}
                errorText={nameReadOnly ? undefined : (shown?.name ?? undefined)}
              >
                <Input
                  value={values.name}
                  readOnly={nameReadOnly}
                  placeholder="Enter a project name"
                  invalid={!nameReadOnly && Boolean(shown?.name)}
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Project description - <i>optional</i>
                  </>
                }
                constraintText="The description can have up to 300 characters."
                errorText={shown?.description ?? undefined}
              >
                <Textarea
                  value={values.description}
                  ariaLabel="Project description"
                  placeholder="Enter a description"
                  invalid={Boolean(shown?.description)}
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="The standard output Bedrock extracts from each file type."
              >
                Standard output
              </Header>
            }
          >
            <StandardOutputFields
              value={values.standardOutput}
              onChange={(standardOutput) => change({ standardOutput })}
              errors={shown}
            />
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Blueprints extract the fields you define, for files of their modality."
              >
                Custom output
              </Header>
            }
          >
            <FormField
              label={
                <>
                  Blueprints - <i>optional</i>
                </>
              }
            >
              <Multiselect
                selectedOptions={options.filter((option) =>
                  values.blueprintArns.includes(option.value ?? ''),
                )}
                options={options}
                onChange={({ detail }) =>
                  change({
                    blueprintArns: detail.selectedOptions.flatMap((option) =>
                      option.value ? [option.value] : [],
                    ),
                  })
                }
                placeholder="Choose blueprints"
                ariaLabel="Blueprints"
                filteringType="auto"
                statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
                loadingText="Loading blueprints"
                errorText="The blueprints could not be loaded."
                empty="No blueprints"
                tokenLimit={5}
                deselectAriaLabel={(option) => `Remove ${option.label ?? option.value ?? ''}`}
              />
            </FormField>
          </Container>
          {changedAlert}
        </SpaceBetween>
      </Form>
    </form>
  );
}
