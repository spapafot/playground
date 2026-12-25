import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedPolicyAlert } from '../../../components/ChangedPolicyAlert';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { getJsonErrorText, isSameJson } from '../../../utils/json';
import { PolicyEditor } from '../components/PolicyEditor';
import { formatPolicyDocument } from '../iam-format';
import { iamPaths } from '../iam-paths';
import { iamQueryKeys, useRole, useUpdateTrustPolicy } from '../iam-queries';
import type { RoleDetail } from '../iam-types';

const TRUST_RELATIONSHIPS_TAB_ID = 'trust-relationships';
const HTTP_BAD_REQUEST = 400;

function TrustPolicyForm({ role }: { role: RoleDetail }) {
  const { roleName } = role;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateTrustPolicy = useUpdateTrustPolicy(roleName);
  const opened = useLoadedState(iamQueryKeys.role(roleName), role);
  const { trustPolicy } = opened.state;
  const [document, setDocument] = useState(() => formatPolicyDocument(trustPolicy));
  const [rejection, setRejection] = useState<{ document: string; message: string } | null>(null);
  const rolePath = iamPaths.role(roleName, TRUST_RELATIONSHIPS_TAB_ID);
  // An API rejection stays under the editor until the document changes
  const errorText =
    rejection?.document === document
      ? rejection.message
      : !document.trim()
        ? 'Enter a trust policy.'
        : undefined;

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (!document.trim() || getJsonErrorText(document)) return;
    if (isSameJson(document, trustPolicy)) {
      navigate(rolePath);
      return;
    }
    updateTrustPolicy.mutate(
      { document, loaded: trustPolicy },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Trust policy updated for ${roleName}.` });
          navigate(rolePath);
        },
        onError: (error) => {
          if (error.status === HTTP_BAD_REQUEST) {
            setRejection({ document, message: error.message });
            return;
          }
          if (opened.reloadAfter(error)) return;
          reportError(error, 'Failed to update the trust policy');
        },
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit trust policy</Header>}
        actions={
          <FormActions
            submitLabel="Update policy"
            isSubmitting={updateTrustPolicy.isPending}
            onCancel={() => navigate(rolePath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container>
            <PolicyEditor
              value={document}
              onChange={setDocument}
              ariaLabel="Trust policy"
              errorText={errorText}
            />
          </Container>
          {opened.hasChanged && (
            <ChangedPolicyAlert policyName="trust policy" storedPolicy={trustPolicy} />
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function EditTrustPolicyPage() {
  const { name: roleName = '' } = useParams();
  const query = useRole(roleName);
  const role = freshData(query);
  if (role) return <TrustPolicyForm role={role} />;

  const { error, refetch } = query;
  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Role not found"
        message={`The role ${roleName} does not exist.`}
        backHref={iamPaths.roles}
        backText="Go to Roles"
      />
    );
  }
  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="role" onRetry={() => void refetch()} />;
  }
  return <LoadingState text="Loading trust policy" />;
}
