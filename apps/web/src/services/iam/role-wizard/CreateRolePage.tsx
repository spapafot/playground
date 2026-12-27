import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { useFormFlash } from '../../../shell/use-form-flash';
import { iamPaths, SERVICE_SEARCH_PARAM } from '../iam-paths';
import { useCreateRole } from '../iam-queries';
import {
  buildCreateRoleInput,
  createDefaultValues,
  findUseCase,
  type RoleWizardValues,
  selectService,
} from './role-wizard-model';
import { type RejectedName, RoleWizard } from './RoleWizard';

const HTTP_CONFLICT = 409;

/** A link such as the launch page's "Create new IAM profile" chooses the service. */
function initialValuesFor(service: string | null): RoleWizardValues {
  const values = createDefaultValues();
  return service && findUseCase(service) ? selectService(values, service) : values;
}

export function CreateRolePage() {
  const navigate = useNavigate();
  const flash = useFormFlash('iam-create-role');
  const createRole = useCreateRole();
  const [searchParams] = useSearchParams();
  const [initialValues] = useState(() => initialValuesFor(searchParams.get(SERVICE_SEARCH_PARAM)));
  const [rejectedName, setRejectedName] = useState<RejectedName | null>(null);

  function submit(values: RoleWizardValues): void {
    const input = buildCreateRoleInput(values);
    createRole.mutate(input, {
      onSuccess: () => {
        flash.reportSuccess(`Role ${input.roleName} created.`);
        navigate(iamPaths.role(input.roleName));
      },
      onError: (error) => {
        if (error.status === HTTP_CONFLICT) {
          setRejectedName({ name: input.roleName, message: error.message });
          return;
        }
        flash.reportFailure(error, 'Failed to create role');
      },
    });
  }

  return (
    <RoleWizard
      initialValues={initialValues}
      isSubmitting={createRole.isPending}
      rejectedName={rejectedName}
      onSubmit={submit}
      onCancel={() => navigate(iamPaths.roles)}
    />
  );
}
