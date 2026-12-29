import Alert from '@cloudscape-design/components/alert';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { saveFailure } from '../../../api/use-loaded-state';
import { DialogError } from '../../../components/DialogError';
import { FormWizard } from '../../../components/FormWizard';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { WIZARD_I18N_STRINGS } from '../../../components/use-wizard-steps';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications } from '../../../shell/notifications';
import { formatActivated } from '../cloudformation-format';
import { cloudformationPaths } from '../cloudformation-paths';
import { useCreateChangeSet, useStack } from '../cloudformation-queries';
import type { StackDetail } from '../cloudformation-types';
import { KeyValue } from '../components/StackSettings';
import { STACK_OPTIONS_URL } from '../documentation';
import { useClientRequestToken } from '../dialogs/stack-dialog';
import { suggestChangeSetName, validateDescription, validateName } from '../form/names';
import {
  NOTIFICATIONS_DESCRIPTION,
  ROLLBACK_DESCRIPTION,
  TAGS_DESCRIPTION,
} from '../form/option-texts';
import {
  CapabilitiesSection,
  DeploymentSection,
  NestedStacksFields,
  NotificationFields,
  type OptionSectionProps,
  PermissionsSection,
  RollbackFields,
  TagsFields,
} from '../form/OptionSections';
import { toParameterInputs } from '../form/parameter-drafts';
import { ParametersSection } from '../form/ParametersSection';
import {
  DeploymentReview,
  describeTemplate,
  NotificationReview,
  ParametersReview,
  PermissionsReview,
  ReviewHeading,
  RollbackReview,
  TagsReview,
} from '../form/ReviewSections';
import { type StackOptions, toSettings, validateOptions } from '../form/stack-options';
import { StackChangedAlert } from '../form/StackChangedAlert';
import { TemplateSections } from '../form/TemplateSections';
import { restartAfter, useStackOptionsForm } from '../form/use-stack-options-form';
import { useStackWizard, useTemplateForm } from '../form/use-template-form';
import { updateBlocker } from '../stack-status';

const STEP = { template: 0, details: 1, options: 2, review: 3 } as const;

interface ChangeSetOptionsStepProps extends OptionSectionProps {
  stack: StackDetail;
}

/** The options without the capabilities, folded as in the console. */
function ChangeSetOptions({ stack, ...section }: ChangeSetOptionsStepProps) {
  const { errors } = section;
  const [isOpen, setIsOpen] = useState({ tags: false, settings: false });
  const hasSettingsError = Boolean(errors.monitoringTime ?? errors.alarmArns ?? errors.topicArns);
  return (
    <SpaceBetween size="l">
      <ExpandableSection
        variant="container"
        headerText="Tags"
        headerDescription={TAGS_DESCRIPTION}
        expanded={isOpen.tags || errors.tags !== undefined}
        onChange={({ detail }) => setIsOpen({ ...isOpen, tags: detail.expanded })}
      >
        <TagsFields {...section} />
      </ExpandableSection>
      <PermissionsSection {...section} stack={stack} />
      <DeploymentSection {...section} stack={stack} hidesDeletion />
      <ExpandableSection
        variant="container"
        headerText="Additional settings"
        expanded={isOpen.settings || hasSettingsError}
        onChange={({ detail }) => setIsOpen({ ...isOpen, settings: detail.expanded })}
      >
        <SpaceBetween size="xl">
          <SpaceBetween size="m">
            <Header variant="h3" description={ROLLBACK_DESCRIPTION}>
              Rollback configuration
            </Header>
            <RollbackFields {...section} />
          </SpaceBetween>
          <SpaceBetween size="m">
            <Header variant="h3" description={NOTIFICATIONS_DESCRIPTION}>
              Notification options
            </Header>
            <NotificationFields {...section} />
          </SpaceBetween>
          <SpaceBetween size="m">
            <Header
              variant="h3"
              description="Creates change sets for all nested stacks specified in your template."
            >
              Change sets for nested stacks
            </Header>
            <NestedStacksFields {...section} />
          </SpaceBetween>
        </SpaceBetween>
      </ExpandableSection>
    </SpaceBetween>
  );
}

function ChangeSetOptionsReview({ options, stack }: { options: StackOptions; stack: StackDetail }) {
  return (
    <SpaceBetween size="l">
      <ExpandableSection variant="container" headerText="Tags">
        <TagsReview options={options} />
      </ExpandableSection>
      <PermissionsReview options={options} stack={stack} />
      <DeploymentReview options={options} hidesDeletion />
      <ExpandableSection variant="container" headerText="Additional settings">
        <SpaceBetween size="l">
          <RollbackReview options={options} stack={stack} />
          <NotificationReview options={options} />
          <KeyValue label="Change sets for nested stacks">
            {formatActivated(options.includesNestedStacks)}
          </KeyValue>
        </SpaceBetween>
      </ExpandableSection>
    </SpaceBetween>
  );
}

function CreateChangeSetForm({ openedWith }: { openedWith: StackDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createChangeSet = useCreateChangeSet(openedWith.id);
  const clientRequestToken = useClientRequestToken();
  const [name, setName] = useState(() => suggestChangeSetName(openedWith.name));
  const [description, setDescription] = useState(openedWith.description ?? '');
  const optionsForm = useStackOptionsForm(openedWith);
  const { state: stack, values: options } = optionsForm;
  const form = useTemplateForm(stack);
  const { prepared, isPreparing, error } = form.preparation;
  const nameError = validateName(name, 'change set');
  const descriptionError = validateDescription(description);
  const optionErrors = prepared ? validateOptions(options, prepared.summary, stack) : {};
  const steps = useStackWizard(
    form,
    (stepIndex) =>
      stepIndex === STEP.details
        ? nameError === null && descriptionError === null && form.areParametersValid
        : Object.keys(optionErrors).length === 0,
    STEP.review,
  );
  const failure = saveFailure(createChangeSet.error, 'Failed to create the change set');
  const blocker = updateBlocker(stack);
  const firstTitle = `Create change set for ${stack.name}`;

  function create(): void {
    if (!prepared) return;
    createChangeSet.mutate(
      {
        ...toSettings(options, prepared.summary, stack),
        name,
        ...(description && { description }),
        template: prepared.input,
        parameters: toParameterInputs(form.fields),
        includeNestedStacks: options.includesNestedStacks,
        loaded: { status: stack.status, updatedTime: stack.updatedTime },
        clientRequestToken,
      },
      {
        onSuccess: ({ id }) => {
          // Whether CloudFormation finds changes is known only on the next page
          notify({ type: 'success', content: `Change set ${name} was requested.` });
          navigate(cloudformationPaths.changeSet(stack.id, id));
        },
        onError: (createError) => restartAfter(createError, optionsForm, form, steps),
      },
    );
  }

  const optionProps = {
    options,
    errors: steps.showsErrors(STEP.options) ? optionErrors : {},
    onChange: optionsForm.change,
  };

  return (
    <FormWizard
      i18nStrings={{ ...WIZARD_I18N_STRINGS, submitButton: 'Create change set' }}
      activeStepIndex={steps.activeStepIndex}
      isLoadingNextStep={isPreparing || createChangeSet.isPending}
      onNavigate={({ detail }) => steps.navigate(detail.requestedStepIndex)}
      onCancel={() => navigate(cloudformationPaths.stack(stack.id, 'change-sets'))}
      onSubmit={() => {
        if (!createChangeSet.isPending) steps.submit(create);
      }}
      steps={[
        {
          title: firstTitle,
          description:
            'A change set is a preview of how the stack will be configured before starting a stack update. This allows you to examine configuration changes before executing the change set.',
          content: (
            <SpaceBetween size="l">
              <StackChangedAlert form={optionsForm} />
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
          title: 'Specify change set details',
          content: prepared && (
            <SpaceBetween size="l">
              <Container
                header={
                  <Header
                    variant="h2"
                    description="A change set is a preview of how this stack will be configured before creating the stack. This allows you to examine various configurations before executing the change set."
                  >
                    Change set details
                  </Header>
                }
              >
                <SpaceBetween size="l">
                  <FormField
                    stretch
                    label="Change set name"
                    constraintText="Change set name can include letters (A-Z and a-z), numbers (0-9), and hyphens."
                    errorText={steps.showsErrors(STEP.details) ? nameError : null}
                  >
                    <Input
                      value={name}
                      placeholder="Enter a change set name"
                      autoComplete={false}
                      onChange={({ detail }) => setName(detail.value)}
                    />
                  </FormField>
                  <FormField
                    stretch
                    label={
                      <>
                        Change set description - <i>optional</i>
                      </>
                    }
                    errorText={steps.showsErrors(STEP.details) ? descriptionError : null}
                  >
                    <Textarea
                      value={description}
                      placeholder="Describe the details of your change set."
                      onChange={({ detail }) => setDescription(detail.value)}
                    />
                  </FormField>
                </SpaceBetween>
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
          title: 'Configure change set options',
          isOptional: true,
          description: (
            <>
              You can add tags, permissions, or additional options, like notifications and a stack
              policy.{' '}
              <Link href={STACK_OPTIONS_URL} external>
                Learn more
              </Link>
            </>
          ),
          content: prepared && (
            <SpaceBetween size="l">
              <ChangeSetOptions {...optionProps} stack={stack} />
              <CapabilitiesSection {...optionProps} summary={prepared.summary} />
            </SpaceBetween>
          ),
        },
        {
          title: 'Review change set',
          content: prepared && (
            <SpaceBetween size="l">
              <ReviewHeading stepNumber={1} onEdit={() => steps.setActiveStepIndex(STEP.template)}>
                {firstTitle}
              </ReviewHeading>
              <Container header={<Header variant="h3">Prerequisite - Prepare template</Header>}>
                <ColumnLayout columns={2} variant="text-grid">
                  <KeyValue label="Change set type">Standard change set</KeyValue>
                  <KeyValue label="Provide a template">{describeTemplate(prepared)}</KeyValue>
                </ColumnLayout>
              </Container>
              <ReviewHeading stepNumber={2} onEdit={() => steps.setActiveStepIndex(STEP.details)}>
                Specify change set details
              </ReviewHeading>
              <Container header={<Header variant="h2">Change set details</Header>}>
                <ColumnLayout columns={2} variant="text-grid">
                  <KeyValue label="Change set name">{name}</KeyValue>
                  <KeyValue label="Change set description">{description || EMPTY_VALUE}</KeyValue>
                </ColumnLayout>
              </Container>
              <ParametersReview fields={form.fields} />
              <ReviewHeading stepNumber={3} onEdit={() => steps.setActiveStepIndex(STEP.options)}>
                Configure stack options - <i>optional</i>
              </ReviewHeading>
              <ChangeSetOptionsReview options={options} stack={stack} />
              <Alert type="info">
                Creation of the change set does not impact your stack. You can review the change set
                and decide whether to execute the changes.
              </Alert>
              <StackChangedAlert form={optionsForm} />
              {failure && <DialogError error={failure} />}
            </SpaceBetween>
          ),
        },
      ]}
    />
  );
}

export function CreateChangeSetPage() {
  const { stackId = '' } = useParams();
  const query = useStack(stackId);
  const stack = freshData(query);

  if (isNotFound(query.error)) {
    return (
      <NotFoundState
        title="Stack not found"
        message="No stack with this name or ID exists."
        backHref={cloudformationPaths.stacks}
        backText="View all stacks"
      />
    );
  }
  // The form finds the stack in the cache by the ID
  if (stack && stack.id !== stackId) {
    return <Navigate to={cloudformationPaths.createChangeSet(stack.id)} replace />;
  }
  if (stack) {
    return (
      <OpenedForm openedWith={stack}>
        {(openedStack) => <CreateChangeSetForm openedWith={openedStack} />}
      </OpenedForm>
    );
  }
  return query.error ? (
    <ResourceErrorAlert
      error={query.error}
      resourceLabel="the stack"
      onRetry={() => void query.refetch()}
    />
  ) : (
    <LoadingState text="Loading stack" />
  );
}
