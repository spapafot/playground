import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQueryClient } from '@tanstack/react-query';
import { Navigate, useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { DialogError } from '../../../components/DialogError';
import { FormWizard } from '../../../components/FormWizard';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { WIZARD_I18N_STRINGS } from '../../../components/use-wizard-steps';
import { useNotifications } from '../../../shell/notifications';
import { cloudformationPaths } from '../cloudformation-paths';
import {
  cloudformationKeys,
  useStack,
  useStackPolicy,
  useUpdateStack,
} from '../cloudformation-queries';
import type { StackDetail } from '../cloudformation-types';
import { useClientRequestToken } from '../dialogs/stack-dialog';
import { toParameterInputs } from '../form/parameter-drafts';
import { ParametersSection } from '../form/ParametersSection';
import { ParametersReview, ReviewHeading, TemplateReview } from '../form/ReviewSections';
import {
  changedPolicy,
  describeOptions,
  reapplyOptions,
  toSettings,
  toStackOptions,
  validateOptions,
} from '../form/stack-options';
import { StackOptionsReview, StackOptionsStep } from '../form/StackOptionsStep';
import { TemplateSections } from '../form/TemplateSections';
import { useStackWizard, useTemplateForm } from '../form/use-template-form';
import { updateBlocker } from '../stack-status';

const STEP = { template: 0, details: 1, options: 2, review: 3 } as const;

function UpdateStackForm({ openedWith }: { openedWith: StackDetail }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const updateStack = useUpdateStack(openedWith.id);
  const clientRequestToken = useClientRequestToken();
  const optionsForm = useEditForm(
    cloudformationKeys.stack(openedWith.id),
    openedWith,
    // The page has read the policy before this form, and a refused update reads it again
    (stack) =>
      toStackOptions(
        stack,
        queryClient.getQueryData<string | null>(cloudformationKeys.policy(stack.id)) ?? null,
      ),
    { reapply: reapplyOptions, describe: describeOptions },
  );
  const { state: stack, values: options } = optionsForm;
  const storedPolicy = optionsForm.opened.stackPolicy || null;
  const form = useTemplateForm(stack);
  const { prepared, isPreparing, error } = form.preparation;
  const optionErrors = prepared ? validateOptions(options, prepared.summary) : {};
  const steps = useStackWizard(
    form,
    (stepIndex) =>
      stepIndex === STEP.details ? form.areParametersValid : Object.keys(optionErrors).length === 0,
    STEP.review,
  );
  const failure = saveFailure(updateStack.error, `Failed to update ${stack.name}`);
  const blocker = updateBlocker(stack);
  const returnPath = cloudformationPaths.stack(openedWith.id);

  function update(): void {
    if (!prepared) return;
    const stackPolicy = changedPolicy(options, storedPolicy);
    updateStack.mutate(
      {
        ...toSettings(options, prepared.summary, stack),
        template: prepared.input,
        parameters: toParameterInputs(form.fields),
        retainExceptOnCreate: options.deletesNewResources,
        ...(stackPolicy !== undefined && { stackPolicy }),
        loaded: {
          status: stack.status,
          updatedTime: stack.updatedTime,
          ...(stackPolicy !== undefined && { stackPolicy: storedPolicy }),
        },
        clientRequestToken,
      },
      {
        onSuccess: () => {
          notify({ type: 'info', content: `Update initiated for ${stack.id}` });
          navigate(cloudformationPaths.stack(stack.id, 'events'));
        },
        onError: (updateError) => {
          if (!optionsForm.reloadAfter(updateError)) return;
          // The template can be another one too, so the form begins with it again
          form.restart();
          steps.setActiveStepIndex(STEP.template);
        },
      },
    );
  }

  const optionProps = {
    options,
    errors: steps.showsErrors(STEP.options) ? optionErrors : {},
    onChange: optionsForm.change,
  };
  const changedAlert = optionsForm.hasChanged && (
    <ChangedFieldsAlert
      setting={`The stack ${stack.name}`}
      replaced={optionsForm.replaced}
      notes={[
        'Go through the steps again: the template and the parameters of the stack can be other ones now.',
      ]}
    />
  );

  return (
    <FormWizard
      i18nStrings={{ ...WIZARD_I18N_STRINGS, submitButton: 'Submit' }}
      activeStepIndex={steps.activeStepIndex}
      isLoadingNextStep={isPreparing || updateStack.isPending}
      onNavigate={({ detail }) => steps.navigate(detail.requestedStepIndex)}
      onCancel={() => navigate(returnPath)}
      onSubmit={() => {
        if (!updateStack.isPending) steps.submit(update);
      }}
      steps={[
        {
          title: 'Update stack',
          content: (
            <SpaceBetween size="l">
              {changedAlert}
              {blocker && (
                <Alert type="warning" header="The stack cannot be updated now">
                  {blocker}
                </Alert>
              )}
              <TemplateSections
                draft={form.draft}
                onChange={form.setDraft}
                prepared={prepared}
                error={error}
                isPreparing={isPreparing}
                showsErrors={steps.showsErrors(STEP.template)}
                hasPreviousTemplate
              />
            </SpaceBetween>
          ),
        },
        {
          title: 'Specify stack details',
          content: prepared && (
            <ParametersSection
              fields={form.fields}
              summary={prepared.summary}
              showsErrors={steps.showsErrors(STEP.details)}
              onChange={form.editParameter}
            />
          ),
        },
        {
          title: 'Configure stack options',
          content: prepared && (
            <StackOptionsStep {...optionProps} summary={prepared.summary} stack={stack} />
          ),
        },
        {
          title: `Review ${stack.name}`,
          content: prepared && (
            <SpaceBetween size="l">
              <ReviewHeading stepNumber={1} onEdit={() => steps.setActiveStepIndex(STEP.template)}>
                Specify template
              </ReviewHeading>
              <TemplateReview prepared={prepared} />
              <ReviewHeading stepNumber={2} onEdit={() => steps.setActiveStepIndex(STEP.details)}>
                Specify stack details
              </ReviewHeading>
              <ParametersReview fields={form.fields} />
              <ReviewHeading stepNumber={3} onEdit={() => steps.setActiveStepIndex(STEP.options)}>
                Configure stack options
              </ReviewHeading>
              <StackOptionsReview options={options} stack={stack} />
              {changedAlert}
              {failure && <DialogError error={failure} />}
            </SpaceBetween>
          ),
        },
      ]}
    />
  );
}

export function UpdateStackPage() {
  const { stackId = '' } = useParams();
  const stackQuery = useStack(stackId);
  const policyQuery = useStackPolicy(stackId);
  const stack = freshData(stackQuery);
  const isPolicyKnown = freshData(policyQuery) !== undefined;

  if (isNotFound(stackQuery.error)) {
    return (
      <NotFoundState
        title="Stack not found"
        message="No stack with this name or ID exists."
        backHref={cloudformationPaths.stacks}
        backText="View all stacks"
      />
    );
  }
  // The form finds the stack and its policy in the cache by the ID
  if (stack && stack.id !== stackId) {
    return <Navigate to={cloudformationPaths.updateStack(stack.id)} replace />;
  }
  // Once the form is there, it keeps what the user typed, whatever a later look answers
  if (stack && isPolicyKnown) {
    return (
      <OpenedForm openedWith={stack}>
        {(openedStack) => <UpdateStackForm openedWith={openedStack} />}
      </OpenedForm>
    );
  }
  const error = stackQuery.error ?? policyQuery.error;
  return error ? (
    <ResourceErrorAlert
      error={error}
      resourceLabel="the stack"
      onRetry={() => {
        void stackQuery.refetch();
        void policyQuery.refetch();
      }}
    />
  ) : (
    <LoadingState text="Loading stack" />
  );
}
