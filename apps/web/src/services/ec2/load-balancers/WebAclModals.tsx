import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { WebAclField } from '../../../components/WebAclField';
import { useNotifications } from '../../../shell/notifications';
import type { WebAclSummary } from './load-balancer-types';
import { loadBalancersApi } from './load-balancers-api';
import { useLoadBalancingMutation } from './load-balancers-queries';
import { WEB_ACL_DESCRIPTION } from './web-acl-texts';

/** null takes the web ACL off. */
function useSetWebAcl(loadBalancerName: string) {
  return useLoadBalancingMutation(
    (webAclArn: string | null) => loadBalancersApi.setWebAcl(loadBalancerName, webAclArn),
    ['load-balancers'],
  );
}

export function AssociateWebAclModal({
  loadBalancerName,
  currentArn,
  onDismiss,
}: {
  loadBalancerName: string;
  currentArn: string | null;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const [webAclArn, setWebAclArn] = useState(currentArn);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const save = useSetWebAcl(loadBalancerName);

  return (
    <FormModal
      header={currentArn ? 'Change web ACL' : 'Associate web ACL'}
      size="large"
      saveLabel={currentArn ? 'Save changes' : 'Associate web ACL'}
      saving={save.isPending}
      error={dialogFailure(save.error, 'Failed to associate the web ACL')}
      onDismiss={onDismiss}
      onSave={() => {
        setHasSubmitted(true);
        if (!webAclArn) return;
        save.mutate(webAclArn, {
          onSuccess: () => {
            notify({ type: 'success', content: 'Successfully associated the web ACL.' });
            onDismiss();
          },
        });
      }}
    >
      <WebAclField
        value={webAclArn}
        description={WEB_ACL_DESCRIPTION}
        onChange={setWebAclArn}
        errorText={hasSubmitted && !webAclArn ? 'Choose a web ACL.' : undefined}
      />
    </FormModal>
  );
}

export function DisassociateWebAclModal({
  loadBalancerName,
  webAcl,
  onDismiss,
}: {
  loadBalancerName: string;
  webAcl: WebAclSummary;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const save = useSetWebAcl(loadBalancerName);

  return (
    <FormModal
      header="Disassociate web ACL"
      saveLabel="Disassociate web ACL"
      saving={save.isPending}
      error={dialogFailure(save.error, 'Failed to disassociate the web ACL')}
      onDismiss={onDismiss}
      onSave={() =>
        save.mutate(null, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully disassociated the web ACL ${webAcl.name}.`,
            });
            onDismiss();
          },
        })
      }
    >
      Requests to <b>{loadBalancerName}</b> are no longer checked by the web ACL{' '}
      <b>{webAcl.name}</b>. The web ACL itself is not deleted.
    </FormModal>
  );
}
