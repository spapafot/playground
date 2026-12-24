import { useNavigate, useParams } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { FormQueryState } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import { useAlias, useUpdateAlias } from '../lambda-queries';
import type { FunctionAlias } from '../lambda-types';
import { AliasForm, toAliasUpdate, type AliasFormValues } from './AliasForm';

/** Built without a capture: the Create alias form with the name fixed. */
export function EditAliasPage() {
  const { name: functionName = '', alias: aliasName = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateAlias = useUpdateAlias(functionName, aliasName);
  const aliasPath = lambdaPaths.alias(functionName, aliasName);

  function save(alias: FunctionAlias, values: AliasFormValues): void {
    const changes = toAliasUpdate(alias, values);
    if (Object.keys(changes).length === 0) {
      navigate(aliasPath);
      return;
    }
    updateAlias.mutate(changes, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully updated alias ${aliasName}.` });
        navigate(aliasPath);
      },
      onError: (error) => reportError(error, `Failed to update alias ${aliasName}`),
    });
  }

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
      {(alias) => (
        <AliasForm
          functionName={functionName}
          alias={alias}
          isSubmitting={updateAlias.isPending}
          onCancel={() => navigate(aliasPath)}
          onSubmit={(values) => save(alias, values)}
        />
      )}
    </FormQueryState>
  );
}
