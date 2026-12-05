import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { lambdaPaths } from '../lambda-paths';
import { useAlias, useUpdateAlias } from '../lambda-queries';
import { AliasForm } from './AliasForm';

/** Built without a capture: the Create alias form with the name fixed. */
export function EditAliasPage() {
  const { name: functionName = '', alias: aliasName = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: alias, error, isPending, refetch } = useAlias(functionName, aliasName);
  const updateAlias = useUpdateAlias(functionName, aliasName);
  const aliasPath = lambdaPaths.alias(functionName, aliasName);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Alias not found"
        message={`The alias ${aliasName} of the function ${functionName} does not exist.`}
        backHref={lambdaPaths.function(functionName, 'aliases')}
        backText="Go to Aliases"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="alias" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading alias" />;

  return (
    <AliasForm
      functionName={functionName}
      alias={alias}
      isSubmitting={updateAlias.isPending}
      onCancel={() => navigate(aliasPath)}
      onSubmit={(input) =>
        updateAlias.mutate(
          {
            functionVersion: input.functionVersion,
            description: input.description,
            additionalVersion: input.additionalVersion,
          },
          {
            onSuccess: () => {
              notify({ type: 'success', content: `Successfully updated alias ${aliasName}.` });
              navigate(aliasPath);
            },
            onError: (updateError) =>
              reportError(updateError, `Failed to update alias ${aliasName}`),
          },
        )
      }
    />
  );
}
