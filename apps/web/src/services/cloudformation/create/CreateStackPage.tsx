import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DialogError } from '../../../components/DialogError';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormWizard } from '../../../components/FormWizard';
import { WIZARD_I18N_STRINGS } from '../../../components/use-wizard-steps';
import { useNotifications } from '../../../shell/notifications';
import { cloudformationPaths } from '../cloudformation-paths';
import { useCreateStack } from '../cloudformation-queries';
import type { CreateStackInput } from '../cloudformation-types';
import { KeyValue } from '../components/StackSettings';
import { useClientRequestToken } from '../dialogs/stack-dialog';
import { validateName } from '../form/names';
import { toParameterInputs } from '../form/parameter-drafts';
import { ParametersSection } from '../form/ParametersSection';
import { ParametersReview, ReviewHeading, TemplateReview } from '../form/ReviewSections';
import {
  changedPolicy,
  NEW_STACK_OPTIONS,
  toSettings,
  validateOptions,
} from '../form/stack-options';
import { StackOptionsReview, StackOptionsStep } from '../form/StackOptionsStep';
import { TemplateSections } from '../form/TemplateSections';
import { useStackWizard, useTemplateForm } from '../form/use-template-form';
import { NewStackChangeSetModal } from './NewStackChangeSetModal';

const STEP = { template: 0, details: 1, options: 2, review: 3 } as const;

export function CreateStackPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createStack = useCreateStack();
  const clientRequestToken = useClientRequestToken();
  const [name, setName] = useState('');
  const [options, setOptions] = useState(NEW_STACK_OPTIONS);
  const [isChangeSetOpen, setIsChangeSetOpen] = useState(false);
  const form = useTemplateForm(null);
  const { prepared, isPreparing, error } = form.preparation;
  const nameError = validateName(name, 'stack');
  const optionErrors = prepared ? validateOptions(options, prepared.summary, null) : {};
  const steps = useStackWizard(
    form,
    (stepIndex) =>
      stepIndex === STEP.details
        ? nameError === null && form.areParametersValid
        : Object.keys(optionErrors).length === 0,
    STEP.review,
  );
  const failure = dialogFailure(createStack.error, `Failed to create ${name}`);

  /** What the stack and a change set for it have in common. */
  function toNewStackInput(): Omit<CreateStackInput, 'clientRequestToken'> | null {
    if (!prepared || prepared.input.kind === 'previous') return null;
    const stackPolicy = changedPolicy(options, null);
    return {
      ...toSettings(options, prepared.summary),
      name,
      template: prepared.input,
      parameters: toParameterInputs(form.fields),
      retainExceptOnCreate: options.deletesNewResources,
      terminationProtection: options.terminationProtection,
      ...(stackPolicy !== undefined && { stackPolicy }),
      ...(options.timeout.trim() && { timeoutInMinutes: Number(options.timeout) }),
    };
  }

  function create(): void {
    const input = toNewStackInput();
    if (!input) return;
    createStack.mutate(
      { ...input, clientRequestToken },
      {
        onSuccess: ({ id }) => {
          notify({ type: 'info', content: `Create initiated for ${id}` });
          navigate(cloudformationPaths.stack(id, 'events'));
        },
      },
    );
  }

  const optionProps = {
    options,
    errors: steps.showsErrors(STEP.options) ? optionErrors : {},
    onChange: (changes: Partial<typeof options>) =>
      setOptions((current) => ({ ...current, ...changes })),
  };
  const newStackInput = isChangeSetOpen ? toNewStackInput() : null;

  return (
    <>
      <FormWizard
        i18nStrings={{ ...WIZARD_I18N_STRINGS, submitButton: 'Submit' }}
        activeStepIndex={steps.activeStepIndex}
        isLoadingNextStep={isPreparing || createStack.isPending}
        onNavigate={({ detail }) => steps.navigate(detail.requestedStepIndex)}
        onCancel={() => navigate(cloudformationPaths.stacks)}
        onSubmit={() => {
          if (!createStack.isPending) steps.submit(create);
        }}
        secondaryActions={
          steps.activeStepIndex === STEP.review ? (
            <Button
              disabled={createStack.isPending}
              onClick={() => steps.submit(() => setIsChangeSetOpen(true))}
            >
              Create change set
            </Button>
          ) : undefined
        }
        steps={[
          {
            title: 'Create stack',
            content: (
              <TemplateSections
                draft={form.draft}
                onChange={form.setDraft}
                prepared={prepared}
                error={error}
                isPreparing={isPreparing}
                showsErrors={steps.showsErrors(STEP.template)}
                hasPreviousTemplate={false}
              />
            ),
          },
          {
            title: 'Specify stack details',
            content: prepared && (
              <SpaceBetween size="l">
                <Container header={<Header variant="h2">Provide a stack name</Header>}>
                  <FormField
                    stretch
                    label="Stack name"
                    constraintText={`Stack name must contain only letters (a-z, A-Z), numbers (0-9), and hyphens (-) and start with a letter. Max 128 characters. Character count: ${name.length}/128.`}
                    errorText={steps.showsErrors(STEP.details) ? nameError : null}
                  >
                    <Input
                      value={name}
                      placeholder="Enter a stack name"
                      autoComplete={false}
                      onChange={({ detail }) => setName(detail.value)}
                    />
                  </FormField>
                </Container>
                <ParametersSection
                  fields={form.fields}
                  summary={prepared.summary}
                  showsErrors={steps.showsErrors(STEP.details)}
                  onChange={form.editParameter}
                />
              </SpaceBetween>
            ),
          },
          {
            title: 'Configure stack options',
            content: prepared && (
              <StackOptionsStep {...optionProps} summary={prepared.summary} stack={null} />
            ),
          },
          {
            title: 'Review and create',
            content: prepared && (
              <SpaceBetween size="l">
                <ReviewHeading
                  stepNumber={1}
                  onEdit={() => steps.setActiveStepIndex(STEP.template)}
                >
                  Specify template
                </ReviewHeading>
                <TemplateReview prepared={prepared} />
                <ReviewHeading stepNumber={2} onEdit={() => steps.setActiveStepIndex(STEP.details)}>
                  Specify stack details
                </ReviewHeading>
                <Container header={<Header variant="h3">Provide a stack name</Header>}>
                  <KeyValue label="Stack name">{name}</KeyValue>
                </Container>
                <ParametersReview fields={form.fields} />
                <ReviewHeading stepNumber={3} onEdit={() => steps.setActiveStepIndex(STEP.options)}>
                  Configure stack options
                </ReviewHeading>
                <StackOptionsReview options={options} stack={null} />
                {failure && <DialogError error={failure} />}
              </SpaceBetween>
            ),
          },
        ]}
      />
      {newStackInput && (
        <NewStackChangeSetModal
          stackInput={newStackInput}
          onDismiss={() => setIsChangeSetOpen(false)}
        />
      )}
    </>
  );
}
