import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { suggestRoleName } from '../../components/service-role';
import { ServiceRoleField } from '../../components/ServiceRoleField';
import { identityMemoryPaths } from '../identity-memory-paths';
import { useCreateMemory } from '../identity-memory-queries';
import {
  hasMemoryFormErrors,
  initialCreateValues,
  type MemoryFormValues,
  ROLE_NAME_PREFIX,
  toCreateMemoryInput,
  validateMemoryForm,
} from './memory-form';
import { MemoryFields } from './MemoryFields';

/** Built without a capture. The memory is Creating for about a second. */
export function CreateMemoryPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createMemory = useCreateMemory();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [values, setValues] = useState<MemoryFormValues>(() =>
    initialCreateValues(defaultRoleName),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateMemoryForm(values);
  const shownErrors = hasSubmitted ? errors : null;

  function change(changes: Partial<MemoryFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasMemoryFormErrors(errors)) return;
    createMemory.mutate(toCreateMemoryInput(values), {
      onSuccess: (memory) => {
        notify({ type: 'success', content: `Memory ${memory.name} is being created.` });
        navigate(identityMemoryPaths.memoryDetails(memory.id));
      },
      onError: (error) => reportError(error, 'Failed to create memory'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create memory" />}
            description="Create a memory that stores the events of your agent's sessions and extracts long-term memory records from them."
          >
            Create memory
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create memory"
            isSubmitting={createMemory.isPending}
            onCancel={() => navigate(identityMemoryPaths.memory)}
          />
        }
      >
        <SpaceBetween size="l">
          <MemoryFields values={values} errors={shownErrors} onChange={change} />
          <Container
            header={
              <Header
                variant="h2"
                description="A role the memory assumes to call other AWS services. The built-in strategies do not need one."
              >
                Execution role - <i>optional</i>
              </Header>
            }
          >
            <SpaceBetween size="l">
              <Checkbox
                checked={values.useExecutionRole}
                onChange={({ detail }) => change({ useExecutionRole: detail.checked })}
              >
                Use an execution role
              </Checkbox>
              {values.useExecutionRole && (
                <ServiceRoleField
                  value={values.serviceRole}
                  onChange={(serviceRole) => change({ serviceRole })}
                  defaultRoleName={defaultRoleName}
                  errorText={shownErrors?.serviceRole}
                />
              )}
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
