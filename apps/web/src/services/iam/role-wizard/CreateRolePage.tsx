import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useFormFlash } from '../components/use-form-flash';
import { iamPaths } from '../iam-paths';
import { useCreateRole } from '../iam-queries';
import {
  buildCreateRoleInput,
  createDefaultValues,
  type RoleWizardValues,
} from './role-wizard-model';
import { type RejectedName, RoleWizard } from './RoleWizard';

const HTTP_CONFLICT = 409;

export function CreateRolePage() {
  const navigate = useNavigate();
  const flash = useFormFlash('iam-create-role');
  const createRole = useCreateRole();
  const [initialValues] = useState(createDefaultValues);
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
