import { useNavigate, useParams } from 'react-router-dom';

import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { FormQueryState } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import { lambdaQueryKeys, useAlias, useUpdateAlias } from '../lambda-queries';
import type { FunctionAlias } from '../lambda-types';
import { AliasForm, toAliasUpdate, type AliasFormValues } from './AliasForm';

function describeWeights({ additionalVersionWeights }: FunctionAlias): string {
  const [additional] = Object.entries(additionalVersionWeights);
  return additional
    ? `Version ${additional[0]} gets ${additional[1]}% of the invocations now.`
    : 'The alias has no additional version now.';
}

function EditAliasForm({ functionName, alias }: { functionName: string; alias: FunctionAlias }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateAlias = useUpdateAlias(functionName, alias.name);
  const {
    state: stored,
    hasChanged,
    reloadAfter,
  } = useLoadedState(lambdaQueryKeys.alias(functionName, alias.name), alias);
  const aliasPath = lambdaPaths.alias(functionName, alias.name);

  function save(values: AliasFormValues): void {
    const changes = toAliasUpdate(alias, values, stored);
    if (Object.keys(changes).length === 0) {
      navigate(aliasPath);
      return;
    }
    updateAlias.mutate(changes, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully updated alias ${alias.name}.` });
        navigate(aliasPath);
      },
      onError: (error) => {
        if (!reloadAfter(error)) reportError(error, `Failed to update alias ${alias.name}`);
      },
    });
  }

  return (
    <AliasForm
      functionName={functionName}
      alias={alias}
      isSubmitting={updateAlias.isPending}
      notice={
        hasChanged && (
          <ChangedElsewhereAlert setting="The weighted version of this alias">
            {describeWeights(stored)} Saving again replaces that with yours.
          </ChangedElsewhereAlert>
        )
      }
      onCancel={() => navigate(aliasPath)}
      onSubmit={save}
    />
  );
}

/** Built without a capture: the Create alias form with the name fixed. */
export function EditAliasPage() {
  const { name: functionName = '', alias: aliasName = '' } = useParams();
  return (
    <FormQueryState
      query={useAlias(functionName, aliasName)}
      resourceLabel="alias"
      notFound={{
        name: `${aliasName} of the function ${functionName}`,
        backHref: lambdaPaths.function(functionName, 'aliases'),
        backText: 'Go to Aliases',
      }}
    >
      {(alias) => <EditAliasForm functionName={functionName} alias={alias} />}
    </FormQueryState>
  );
}
