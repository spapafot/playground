import { useNavigate, useParams } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { FunctionPageState } from '../components/FunctionPageState';
import { lambdaPaths } from '../lambda-paths';
import { useCreateAlias, useFunction } from '../lambda-queries';
import { AliasForm, toAliasInput } from './AliasForm';

export function CreateAliasPage() {
  const { name: functionName = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const query = useFunction(functionName);
  const createAlias = useCreateAlias(functionName);

  return (
    <FunctionPageState functionName={functionName} query={query}>
      {() => (
        <AliasForm
          functionName={functionName}
          isSubmitting={createAlias.isPending}
          onCancel={() => navigate(lambdaPaths.function(functionName, 'aliases'))}
          onSubmit={(values) => {
            const input = { name: values.name, ...toAliasInput(values) };
            createAlias.mutate(input, {
              onSuccess: (alias) => {
                notify({
                  type: 'success',
                  content: `Successfully created alias ${alias.name} for function ${functionName}.`,
                });
                navigate(lambdaPaths.alias(functionName, alias.name));
              },
              onError: (error) => reportError(error, `Failed to create alias ${input.name}`),
            });
          }}
        />
      )}
    </FunctionPageState>
  );
}
