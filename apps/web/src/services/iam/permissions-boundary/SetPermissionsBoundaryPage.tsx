import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { PolicyPickerTable } from '../components/PolicyPickerTable';
import { iamPaths } from '../iam-paths';
import { useRole, useUser } from '../iam-queries';
import type { BoundedPrincipalKind } from './permissions-boundary-api';
import { useSetPermissionsBoundary } from './permissions-boundary-queries';

const PERMISSIONS_TAB_ID = 'permissions';

interface SetPermissionsBoundaryFormProps {
  kind: BoundedPrincipalKind;
  name: string;
  currentBoundaryArn: string | null;
}

/** "Set permissions boundary" of a role or user (built without a capture). */
function SetPermissionsBoundaryForm({
  kind,
  name,
  currentBoundaryArn,
}: SetPermissionsBoundaryFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setBoundary = useSetPermissionsBoundary(kind, name);
  const [selectedArns, setSelectedArns] = useState<string[]>(
    currentBoundaryArn ? [currentBoundaryArn] : [],
  );
  const principalPath = iamPaths.principal(kind, name, PERMISSIONS_TAB_ID);
  const [selectedArn] = selectedArns;

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (!selectedArn) return;
    setBoundary.mutate(selectedArn, {
      onSuccess: () => {
        notify({ type: 'success', content: `Permissions boundary set for ${name}.` });
        navigate(principalPath);
      },
      onError: (error) => reportError(error, 'Failed to set the permissions boundary'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description="Choose one managed policy. It sets the maximum permissions that the permissions policies can grant."
          >
            Set permissions boundary for {name}
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Set boundary"
            isSubmitting={setBoundary.isPending}
            isSubmitDisabled={!selectedArn || selectedArn === currentBoundaryArn}
            onCancel={() => navigate(principalPath)}
          />
        }
      >
        <PolicyPickerTable
          title="Permissions policies"
          selectionType="single"
          selectedArns={selectedArns}
          onSelectionChange={setSelectedArns}
          columns={['type', 'usedAs', 'description']}
        />
      </Form>
    </form>
  );
}

export function SetRoleBoundaryPage() {
  const { name = '' } = useParams();
  const role = useRole(name);
  if (role.isPending) return null;
  return (
    <SetPermissionsBoundaryForm
      kind="role"
      name={name}
      currentBoundaryArn={role.data?.permissionsBoundaryArn ?? null}
    />
  );
}

export function SetUserBoundaryPage() {
  const { name = '' } = useParams();
  const user = useUser(name);
  if (user.isPending) return null;
  return (
    <SetPermissionsBoundaryForm
      kind="user"
      name={name}
      currentBoundaryArn={user.data?.permissionsBoundaryArn ?? null}
    />
  );
}
