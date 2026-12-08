import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import { TagsEditor } from '../../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { settingValue, isTurnedOn } from '../../account-settings/account-settings-model';
import { useAccountSettings } from '../../account-settings/account-settings-queries';
import { ecsPaths } from '../../ecs-paths';
import { DEFAULT_EXECUTION_ROLE_NAME } from '../task-definitions-api';
import {
  useCreateDefaultExecutionRole,
  useRegisterTaskDefinition,
  useRoleOptions,
} from '../task-definitions-queries';
import type { TaskDefinitionDetail } from '../task-definitions-types';
import { BrowseEcrImagesModal } from './BrowseEcrImagesModal';
import { ContainerEditor } from './ContainerEditor';
import { errorAt, FormSection, hasErrorUnder, qualified } from './form-section';
import { InfrastructureContainer } from './InfrastructureContainer';
import { StorageContainer } from './StorageContainer';
import {
  CREATE_DEFAULT_ROLE,
  createContainerDraft,
  MAX_CONTAINERS,
  NAME_CONSTRAINT,
  renameFamily,
  toRegisterInput,
  validateForm,
  type ContainerDraft,
  type TaskDefinitionFormValues,
} from './task-definition-form-model';

interface TaskDefinitionFormProps {
  /** The h1: "Create new task definition" or "Create new revision". */
  title: string;
  initialValues: TaskDefinitionFormValues;
  /** A new revision keeps its family. */
  isFamilyReadOnly?: boolean;
  cancelHref: string;
}

export function createdMessage(detail: TaskDefinitionDetail): string {
  const { family, revision } = detail.taskDefinition;
  return `Task definition ${family}:${revision} has been successfully created.`;
}

/** Create new task definition and Create new revision: the captured form with Fargate only. */
export function TaskDefinitionForm({
  title,
  initialValues,
  isFamilyReadOnly = false,
  cancelHref,
}: TaskDefinitionFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const roles = useRoleOptions();
  const accountSettings = useAccountSettings();
  const createRole = useCreateDefaultExecutionRole();
  const register = useRegisterTaskDefinition();
  const [values, setValues] = useState(initialValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [browsingContainer, setBrowsingContainer] = useState<number | null>(null);

  // "Create default role" turns into the role itself once ecsTaskExecutionRole exists
  const defaultRole = roles.data?.find((role) => role.roleName === DEFAULT_EXECUTION_ROLE_NAME);
  const executionRole =
    values.executionRole === CREATE_DEFAULT_ROLE && defaultRole
      ? defaultRole.arn
      : values.executionRole;
  const errors = hasSubmitted ? validateForm(values, executionRole) : {};
  const isTaggingAuthorizationOn =
    accountSettings.data !== undefined &&
    isTurnedOn(settingValue(accountSettings.data, 'tagResourceAuthorization'));
  const containerNames = values.containers.map((container) => container.name.trim());
  const remainingContainers = MAX_CONTAINERS - values.containers.length;

  function change(changes: Partial<TaskDefinitionFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function changeContainer(index: number, changes: Partial<ContainerDraft>): void {
    setValues((current) => ({
      ...current,
      containers: current.containers.map((container, containerIndex) =>
        containerIndex === index ? { ...container, ...changes } : container,
      ),
    }));
  }

  function removeContainer(index: number): void {
    setValues((current) => {
      const removedName = current.containers[index]?.name.trim();
      return {
        ...current,
        containers: current.containers.filter(
          (_container, containerIndex) => containerIndex !== index,
        ),
        mountPoints: current.mountPoints.filter((row) => row.containerName !== removedName),
        volumesFrom: current.volumesFrom.filter(
          (row) => row.containerName !== removedName && row.sourceContainer !== removedName,
        ),
      };
    });
  }

  async function resolveExecutionRole(): Promise<string | undefined | null> {
    if (executionRole !== CREATE_DEFAULT_ROLE) return executionRole || undefined;
    try {
      return (await createRole.mutateAsync()).arn;
    } catch (error) {
      reportError(error as ApiError, 'Failed to create the task execution role');
      return null;
    }
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.keys(validateForm(values, executionRole)).length > 0) return;
    const executionRoleArn = await resolveExecutionRole();
    if (executionRoleArn === null) return;
    register.mutate(toRegisterInput(values, executionRoleArn), {
      onSuccess: (detail) => {
        notify({ type: 'success', content: createdMessage(detail) });
        const { family = values.family, revision = 1 } = detail.taskDefinition;
        navigate(ecsPaths.revision(family, revision));
      },
      onError: (error) => reportError(error, 'Failed to create task definition'),
    });
  }

  return (
    <>
      <form onSubmit={(event) => void submit(event)} noValidate>
        <Form
          header={
            <Header variant="h1" info={<InfoLink topic="Task definition" />}>
              {title}
            </Header>
          }
          actions={
            <FormActions
              submitLabel="Create"
              isSubmitting={createRole.isPending || register.isPending}
              onCancel={() => navigate(cancelHref)}
            />
          }
        >
          <SpaceBetween size="l">
            <Container header={<Header variant="h2">Task definition configuration</Header>}>
              <FormField
                label="Task definition family"
                info={<InfoLink topic="Task definition family" />}
                description="Specify a unique task definition family name."
                constraintText={NAME_CONSTRAINT}
                errorText={errorAt(errors, 'family')}
              >
                <Input
                  value={values.family}
                  readOnly={isFamilyReadOnly}
                  placeholder="Task definition family name"
                  ariaLabel="Task definition family"
                  invalid={errorAt(errors, 'family') !== undefined}
                  onChange={({ detail }) =>
                    setValues((current) => renameFamily(current, detail.value))
                  }
                />
              </FormField>
            </Container>
            <InfrastructureContainer
              values={values}
              executionRole={executionRole}
              errors={errors}
              roleLists={{
                roles: roles.data,
                isLoading: roles.isPending,
                isError: roles.isError,
                onRefresh: () => void roles.refetch(),
              }}
              onChange={change}
            />
            {values.containers.map((container, index) => (
              <ContainerEditor
                key={container.id}
                container={container}
                index={index}
                containerNames={containerNames}
                errors={errors}
                canRemove={values.containers.length > 1}
                onChange={(changes) => changeContainer(index, changes)}
                onRemove={() => removeContainer(index)}
                onBrowseImages={() => setBrowsingContainer(index)}
              />
            ))}
            <FormField
              constraintText={`You can add up to ${remainingContainers} more containers.`}
              errorText={errorAt(errors, 'containers')}
            >
              <Button
                iconName="add-plus"
                formAction="none"
                disabled={remainingContainers <= 0}
                onClick={() =>
                  change({
                    containers: [...values.containers, createContainerDraft(values.family, false)],
                  })
                }
              >
                Add container
              </Button>
            </FormField>
            <StorageContainer values={values} errors={errors} onChange={change} />
            <FormSection
              variant="container"
              header={qualified('Tags', 'optional')}
              info={<InfoLink topic="Tags" />}
              description="Tags help you to identify and organize your task definitions."
              hasError={hasErrorUnder(errors, 'tags')}
            >
              <SpaceBetween size="m">
                {isTaggingAuthorizationOn && (
                  <Alert
                    type="info"
                    header="Account settings for Resource Tagging Authorization are currently turned on."
                  >
                    The ecs:TagResource Action is required to tag ECS resources.
                  </Alert>
                )}
                <TagsEditor
                  tags={values.tags}
                  onChange={(tags) => change({ tags })}
                  keyErrors={Object.fromEntries(
                    values.tags.map((_tag, index) => [index, errorAt(errors, `tags.${index}`)]),
                  )}
                  empty="No tags associated with the resource."
                  addButtonText="Add tag"
                />
              </SpaceBetween>
            </FormSection>
          </SpaceBetween>
        </Form>
      </form>
      {browsingContainer !== null && (
        <BrowseEcrImagesModal
          onDismiss={() => setBrowsingContainer(null)}
          onSelect={(image) => {
            changeContainer(browsingContainer, { image });
            setBrowsingContainer(null);
          }}
        />
      )}
    </>
  );
}
