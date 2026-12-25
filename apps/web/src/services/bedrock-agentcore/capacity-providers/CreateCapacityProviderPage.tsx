import Alert from '@cloudscape-design/components/alert';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { resolveServiceRoleArn, suggestRoleName } from '../components/service-role';
import {
  capacityFormValues,
  type CapacityFormValues,
  hasCapacityFormErrors,
  ROLE_NAME_PREFIX,
  toCreateCapacityProviderInput,
  validateCapacityForm,
} from './capacity-form';
import { CAPACITY_LIMITATION, formatOtherSettings } from './capacity-format';
import { capacityPaths, DUPLICATE_SEARCH_PARAM } from './capacity-paths';
import { useCapacityProvider, useCreateCapacityProvider } from './capacity-queries';
import type { CapacityProvider } from './capacity-types';
import { CapacityProviderFormFields } from './CapacityProviderFormFields';
import { CapacityProviderNotFound } from './CapacityProviderNotFound';

function CreateCapacityProviderForm({ duplicated }: { duplicated?: CapacityProvider }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createProvider = useCreateCapacityProvider();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [values, setValues] = useState(() => capacityFormValues(defaultRoleName, duplicated));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isCreatingRole, setIsCreatingRole] = useState(false);
  const errors = validateCapacityForm(values);
  const otherSettings = duplicated?.otherSettings ?? [];

  function change(changes: Partial<CapacityFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasCapacityFormErrors(errors)) return;
    let roleArn: string;
    setIsCreatingRole(true);
    try {
      roleArn = await resolveServiceRoleArn(values.role);
      // A retry after a failed create reuses the role instead of creating it again
      if (values.role.mode === 'new') change({ role: { mode: 'existing', roleArn } });
    } catch (error) {
      reportError(error as ApiError, 'Failed to create the service role');
      return;
    } finally {
      setIsCreatingRole(false);
    }
    createProvider.mutate(toCreateCapacityProviderInput(values, roleArn, duplicated?.id), {
      onSuccess: ({ id, name }) => {
        notify({ type: 'success', content: `Capacity provider ${name} is being created.` });
        navigate(capacityPaths.provider(id));
      },
      onError: (error) => reportError(error, 'Failed to create capacity provider'),
    });
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Form
        header={
          <Header variant="h1" description={CAPACITY_LIMITATION}>
            Create capacity provider
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create capacity provider"
            isSubmitting={isCreatingRole || createProvider.isPending}
            onCancel={() => navigate(capacityPaths.list)}
          />
        }
      >
        <SpaceBetween size="l">
          {duplicated && otherSettings.length > 0 && (
            <Alert type="info">
              The new capacity provider also gets the settings of {duplicated.name} that this form
              does not have: {formatOtherSettings(otherSettings)}.
            </Alert>
          )}
          <CapacityProviderFormFields
            values={values}
            onChange={change}
            errors={hasSubmitted ? errors : null}
            defaultRoleName={defaultRoleName}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. "Duplicate" opens it with the settings of another one. */
export function CreateCapacityProviderPage() {
  const [searchParams] = useSearchParams();
  const duplicatedId = searchParams.get(DUPLICATE_SEARCH_PARAM) ?? '';
  const query = useCapacityProvider(duplicatedId);
  const { error, refetch } = query;
  const duplicated = freshData(query);

  if (!duplicatedId) return <CreateCapacityProviderForm />;
  // An open form stays, with its input, when a later read fails
  if (duplicated) return <CreateCapacityProviderForm duplicated={duplicated} />;
  if (isNotFound(error)) return <CapacityProviderNotFound id={duplicatedId} />;
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="capacity provider"
        onRetry={() => void refetch()}
      />
    );
  }
  return <LoadingState text="Loading capacity provider" />;
}
