import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isChangedSinceOpened } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { useNotifications } from '../../../shell/notifications';
import { ChangedSettingAlert } from '../components/ChangedSettingAlert';
import { TAB_PARAM } from '../s3-paths';
import { isSameContent } from '../shared/is-same-content';
import { ResourceFormGuard } from '../shared/ResourceFormGuard';
import { useLoadedValue } from '../shared/use-loaded-value';
import { AccessPointScopeFields } from './AccessPointScopeFields';
import { scopeDraftError, toScope, toScopeDraft } from './access-point-scope-form';
import { directoryAccessPointPaths } from './access-points-paths';
import { useAccessPoint, usePutAccessPointScope } from './access-points-queries';
import type { AccessPointDetail } from './access-points-types';

function ScopeForm({ accessPoint }: { accessPoint: AccessPointDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const putScope = usePutAccessPointScope(accessPoint.name);
  const [opened] = useState(() => toScopeDraft(accessPoint.scope));
  const [scope, setScope] = useState(opened);
  const { loaded, hasChanged, noteRefusal } = useLoadedValue(accessPoint.scope);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const error = scopeDraftError(scope);
  const returnPath = `${directoryAccessPointPaths.detail(accessPoint.name)}?${TAB_PARAM}=permissions`;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (error) return;
    // An unchanged empty scope must not remove one that was set since
    if (!hasChanged && isSameContent(toScope(scope), toScope(opened))) {
      navigate(returnPath);
      return;
    }
    putScope.mutate(
      { ...toScope(scope), loaded: loaded ?? undefined },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully edited the scope of access point "${accessPoint.name}"`,
          });
          navigate(returnPath);
        },
        onError: noteRefusal,
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        errorText={isChangedSinceOpened(putScope.error) ? undefined : putScope.error?.message}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={putScope.isPending}
            onCancel={() => navigate(returnPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Access point scope</Header>}>
            <AccessPointScopeFields
              value={scope}
              onChange={setScope}
              errorText={isSubmitted ? error : undefined}
            />
          </Container>
          {hasChanged && <ChangedSettingAlert setting="The access point scope" />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function EditAccessPointScopePage() {
  const { accessPoint: name = '' } = useParams();
  const query = useAccessPoint(name);

  return (
    <ContentLayout header={<Header variant="h1">Edit access point scope</Header>}>
      <ResourceFormGuard
        resourceType="access point"
        resourceName={name}
        query={query}
        listPath={directoryAccessPointPaths.list}
        listText="View all access points"
      >
        {(accessPoint) => <ScopeForm accessPoint={accessPoint} />}
      </ResourceFormGuard>
    </ContentLayout>
  );
}
