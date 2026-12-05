import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { iamPaths } from '../iam-paths';
import { useAttachPolicies, usePrincipalPolicies } from '../iam-queries';
import type { PrincipalKind } from '../iam-types';
import { PolicyPickerTable } from './PolicyPickerTable';

const PERMISSIONS_TAB_ID = 'permissions';

const KIND_LABELS: Record<PrincipalKind, string> = {
  role: 'role',
  user: 'user',
  group: 'user group',
};

/**
 * "Add permissions" > "Attach policies" of a role, user or group (built without a capture).
 * Lists the managed policies that are not attached yet.
 */
function AttachPoliciesPage({ kind }: { kind: PrincipalKind }) {
  const { name = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const attachedPolicies = usePrincipalPolicies(kind, name);
  const attachPolicies = useAttachPolicies(kind, name);
  const [selectedArns, setSelectedArns] = useState<string[]>([]);
  const principalPath = iamPaths.principal(kind, name, PERMISSIONS_TAB_ID);
  const attachedArns = (attachedPolicies.data ?? [])
    .filter((policy) => policy.viaGroupName === null)
    .flatMap((policy) => (policy.policyArn ? [policy.policyArn] : []));

  function submit(event: FormEvent): void {
    event.preventDefault();
    attachPolicies.mutate(selectedArns, {
      onSuccess: () => {
        const noun = selectedArns.length === 1 ? 'Policy was' : 'Policies were';
        notify({
          type: 'success',
          content: `${noun} successfully attached to ${KIND_LABELS[kind]}.`,
        });
        navigate(principalPath);
      },
      onError: (error) => reportError(error, 'Failed to attach policies'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Attach permission policies to {name}</Header>}
        actions={
          <FormActions
            submitLabel="Add permissions"
            isSubmitting={attachPolicies.isPending}
            isSubmitDisabled={selectedArns.length === 0}
            onCancel={() => navigate(principalPath)}
          />
        }
      >
        <PolicyPickerTable
          title="Other permissions policies"
          selectedArns={selectedArns}
          onSelectionChange={setSelectedArns}
          columns={['type', 'usedAs', 'description']}
          excludedArns={attachedArns}
        />
      </Form>
    </form>
  );
}

export function AttachRolePoliciesPage() {
  return <AttachPoliciesPage kind="role" />;
}

export function AttachUserPoliciesPage() {
  return <AttachPoliciesPage kind="user" />;
}

export function AttachGroupPoliciesPage() {
  return <AttachPoliciesPage kind="group" />;
}
