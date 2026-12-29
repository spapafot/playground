import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFormFlash } from '../../../shell/use-form-flash';
import { changedFields } from '../../../utils/changed-fields';
import { reapplyFields } from '../../../utils/edited-form';
import { formatRoutes } from '../stepfunctions-format';
import { stepFunctionsPaths } from '../stepfunctions-paths';
import { stepFunctionsKeys, useAlias, useUpdateAlias } from '../stepfunctions-queries';
import type { Alias } from '../stepfunctions-types';
import { aliasErrors, type AliasValues, toRoutes, valuesOfAlias } from './alias-values';
import { AliasFields } from './AliasFields';
import { AliasNotFound } from './AliasNotFound';

const FLASH_ID = 'edit-alias';

function reapply(opened: AliasValues, current: AliasValues, reopened: AliasValues): AliasValues {
  // The shares only make sense together with their versions
  return reapplyFields(opened, current, reopened, [
    ['version', 'isSplit', 'secondVersion', 'weight'],
  ]);
}

function describe(values: AliasValues) {
  return {
    Description: values.description,
    'Routing configuration': formatRoutes(toRoutes(values)),
  };
}

function EditAliasForm({ stateMachineName, alias }: { stateMachineName: string; alias: Alias }) {
  const navigate = useNavigate();
  const { reportFailure, reportSuccess } = useFormFlash(FLASH_ID);
  const saving = useUpdateAlias(stateMachineName, alias.name);
  const form = useEditForm(
    stepFunctionsKeys.alias(stateMachineName, alias.name),
    alias,
    valuesOfAlias,
    { reapply, describe },
  );
  const { values, opened, state } = form;
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = aliasErrors(values);
  const aliasPath = stepFunctionsPaths.alias(stateMachineName, alias.name);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    const changes = changedFields(
      { description: opened.description, routes: toRoutes(opened) },
      { description: values.description, routes: toRoutes(values) },
    );
    if (Object.keys(changes).length === 0) {
      void navigate(aliasPath);
      return;
    }
    saving.mutate(
      { ...changes, ...(changes.routes && { loadedRoutes: state.routes }) },
      {
        onSuccess: () => {
          reportSuccess(`Alias ${alias.name} was saved.`);
          void navigate(aliasPath);
        },
        onError: (error) => {
          if (!form.reloadAfter(error)) reportFailure(error, 'Failed to save the alias');
        },
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit alias</Header>}
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={saving.isPending}
            onCancel={() => void navigate(aliasPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <AliasFields
            stateMachineName={stateMachineName}
            values={values}
            onChange={form.change}
            isNew={false}
            errors={hasSubmitted ? errors : {}}
          />
          {form.hasChanged && <ChangedFieldsAlert setting="The alias" replaced={form.replaced} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function EditAliasPage() {
  const { stateMachineName = '', aliasName = '' } = useParams();
  const query = useAlias(stateMachineName, aliasName);
  const alias = freshData(query);
  if (isNotFound(query.error)) {
    return <AliasNotFound stateMachineName={stateMachineName} aliasName={aliasName} />;
  }
  if (alias) {
    return (
      <OpenedForm openedWith={alias}>
        {(opened) => <EditAliasForm stateMachineName={stateMachineName} alias={opened} />}
      </OpenedForm>
    );
  }
  return query.error ? (
    <ResourceErrorAlert
      error={query.error}
      resourceLabel="alias"
      onRetry={() => void query.refetch()}
    />
  ) : (
    <LoadingState text="Loading alias" />
  );
}
