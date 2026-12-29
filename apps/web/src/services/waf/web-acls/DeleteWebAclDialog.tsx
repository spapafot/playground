import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import { useNavigate } from 'react-router-dom';

import { ActionLink } from '../../../components/ActionLink';
import { DeleteDialog } from '../components/DeleteDialog';
import { WEB_ACL_LABEL } from '../waf-labels';
import { wafPaths } from '../waf-paths';
import { useDeleteWafResource, useProtectedResources } from '../waf-queries';
import type { ProtectedResource, WafKey } from '../waf-types';

interface BlockedReasonProps {
  resources: ProtectedResource[];
  onManageResources: () => void;
}

function BlockedReason({ resources, onManageResources }: BlockedReasonProps) {
  if (resources.some(({ name }) => name === null)) {
    return (
      <Alert type="warning" header={`This ${WEB_ACL_LABEL} cannot be deleted`}>
        It protects a resource that no longer exists. The emulator keeps that association and
        refuses to remove it, so the {WEB_ACL_LABEL} stays until the emulator starts again. On AWS
        the association goes away with the resource.
      </Alert>
    );
  }
  return (
    <Alert type="warning" header={`This ${WEB_ACL_LABEL} still protects resources`}>
      Disassociate them first under{' '}
      <ActionLink onClick={onManageResources}>Manage resources</ActionLink>.
    </Alert>
  );
}

interface DeleteWebAclDialogProps {
  webAcl: WafKey;
  onDismiss: () => void;
  onDeleted: () => void;
}

export function DeleteWebAclDialog({ webAcl, onDismiss, onDeleted }: DeleteWebAclDialogProps) {
  const navigate = useNavigate();
  const deletion = useDeleteWafResource('web-acls');
  const { data: resources, isPending } = useProtectedResources(webAcl);
  const isBlocked = resources !== undefined && resources.length > 0;

  return (
    <DeleteDialog
      resourceType="Protection pack (web ACL)"
      name={webAcl.name}
      deletion={deletion}
      variables={webAcl}
      isBlocked={isBlocked || isPending}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      {isBlocked && (
        <BlockedReason
          resources={resources}
          onManageResources={() => {
            onDismiss();
            navigate(wafPaths.webAcl(webAcl, 'resources'));
          }}
        />
      )}
      {isPending && <Box color="text-status-inactive">Loading the resources that it protects</Box>}
    </DeleteDialog>
  );
}
