import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useFormFlash } from '../../../shell/use-form-flash';
import { STATE_MACHINE_TABS, stepFunctionsPaths } from '../stepfunctions-paths';
import { useCreateAlias } from '../stepfunctions-queries';
import { aliasErrors, BLANK_ALIAS, toRoutes } from './alias-values';
import { AliasFields } from './AliasFields';

const FLASH_ID = 'create-alias';

export function CreateAliasPage() {
  const { stateMachineName = '' } = useParams();
  const navigate = useNavigate();
  const { reportFailure, reportSuccess } = useFormFlash(FLASH_ID);
  const creation = useCreateAlias(stateMachineName);
  const [values, setValues] = useState(BLANK_ALIAS);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = aliasErrors(values);
  const aliasesPath = stepFunctionsPaths.stateMachine(stateMachineName, STATE_MACHINE_TABS.aliases);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    creation.mutate(
      { name: values.name, description: values.description, routes: toRoutes(values) },
      {
        onSuccess: () => {
          reportSuccess(`Alias ${values.name} was created.`);
          void navigate(aliasesPath);
        },
        onError: (error) => reportFailure(error, 'Failed to create the alias'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Create alias</Header>}
        actions={
          <FormActions
            submitLabel="Create alias"
            isSubmitting={creation.isPending}
            onCancel={() => void navigate(aliasesPath)}
          />
        }
      >
        <AliasFields
          stateMachineName={stateMachineName}
          values={values}
          onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
          isNew
          errors={hasSubmitted ? errors : {}}
        />
      </Form>
    </form>
  );
}
