import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { LoadingState } from '../../../../components/LoadingState';
import { ecsPaths } from '../../ecs-paths';
import { DEFAULT_EXECUTION_ROLE_NAME } from '../task-definitions-api';
import { useRoleOptions } from '../task-definitions-queries';
import {
  createDefaultValues,
  toRegisterInput,
  type TaskDefinitionFormValues,
} from './task-definition-form-model';
import { TaskDefinitionForm } from './TaskDefinitionForm';
import { TaskDefinitionJsonForm } from './TaskDefinitionJsonForm';

const JSON_TEMPLATE_IMAGE = 'nginx:latest';

/**
 * The form's defaults as JSON. Log collection needs an execution role on Fargate, so the template
 * keeps awslogs only when ecsTaskExecutionRole exists to name.
 */
function jsonTemplate(executionRoleArn: string | undefined): string {
  const defaults = createDefaultValues();
  const values: TaskDefinitionFormValues = {
    ...defaults,
    containers: defaults.containers.map((container) => ({
      ...container,
      image: JSON_TEMPLATE_IMAGE,
      logCollection: executionRoleArn !== undefined,
    })),
  };
  return JSON.stringify(toRegisterInput(values, executionRoleArn), null, 2);
}

function CreateWithJson() {
  const roles = useRoleOptions();
  if (roles.isPending) return <LoadingState text="Loading task definition template" />;
  const defaultRole = roles.data?.find((role) => role.roleName === DEFAULT_EXECUTION_ROLE_NAME);
  return (
    <TaskDefinitionJsonForm
      title="Create new task definition with JSON"
      initialText={jsonTemplate(defaultRole?.arn)}
      cancelHref={ecsPaths.taskDefinitions}
    />
  );
}

function CreateWithForm() {
  // Generated once: a new name on every render would replace what the user typed
  const [initialValues] = useState(() => createDefaultValues());
  return (
    <TaskDefinitionForm
      title="Create new task definition"
      initialValues={initialValues}
      cancelHref={ecsPaths.taskDefinitions}
    />
  );
}

/** Create new task definition (captured) and its JSON mode, `?mode=json`. */
export function CreateTaskDefinitionPage() {
  const [searchParams] = useSearchParams();
  return searchParams.get('mode') === 'json' ? <CreateWithJson /> : <CreateWithForm />;
}
