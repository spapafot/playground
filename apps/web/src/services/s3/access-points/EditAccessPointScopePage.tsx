import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications } from '../../../shell/notifications';
import { TAB_PARAM } from '../s3-paths';
import { ResourceGuard } from '../shared/ResourceGuard';
import { AccessPointScopeFields } from './AccessPointScopeFields';
import { scopeDraftError, toScope, toScopeDraft } from './access-point-scope-form';
import { directoryAccessPointPaths } from './access-points-paths';
import { useAccessPoint, usePutAccessPointScope } from './access-points-queries';
import type { AccessPointDetail } from './access-points-types';

function ScopeForm({ accessPoint }: { accessPoint: AccessPointDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const putScope = usePutAccessPointScope(accessPoint.name);
  const [scope, setScope] = useState(() => toScopeDraft(accessPoint.scope));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const error = scopeDraftError(scope);
  const returnPath = `${directoryAccessPointPaths.detail(accessPoint.name)}?${TAB_PARAM}=permissions`;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (error) return;
    putScope.mutate(toScope(scope), {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully edited the scope of access point "${accessPoint.name}"`,
        });
        navigate(returnPath);
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        errorText={putScope.error?.message}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={putScope.isPending}
            onCancel={() => navigate(returnPath)}
          />
        }
      >
        <Container header={<Header variant="h2">Access point scope</Header>}>
          <AccessPointScopeFields
            value={scope}
            onChange={setScope}
            errorText={isSubmitted ? error : undefined}
          />
        </Container>
      </Form>
    </form>
  );
}

export function EditAccessPointScopePage() {
  const { accessPoint: name = '' } = useParams();
  const query = useAccessPoint(name);

  return (
    <ContentLayout header={<Header variant="h1">Edit access point scope</Header>}>
      <ResourceGuard
        resourceType="access point"
        resourceName={name}
        query={query}
        listPath={directoryAccessPointPaths.list}
        listText="View all access points"
      >
        {(accessPoint) => <ScopeForm accessPoint={accessPoint} />}
      </ResourceGuard>
    </ContentLayout>
  );
}
