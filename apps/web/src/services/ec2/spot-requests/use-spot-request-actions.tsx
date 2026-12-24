import type { ButtonDropdownProps } from '@cloudscape-design/components/button-dropdown';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { ManageTagsModal } from '../components/ManageTagsModal';
import { canCancel, canModifyCapacity } from './spot-request-rules';
import type { SpotRequest } from './spot-request-types';
import { spotRequestPaths } from './spot-requests-paths';
import { CancelSpotRequestModal, ModifyTargetCapacityModal } from './SpotRequestModals';

type RequestDialog = 'modify' | 'cancel' | 'tags';

/** The actions on one request, for the list and the detail page, and the dialog that is open. */
export function useSpotRequestActions(request: SpotRequest | undefined): {
  items: ButtonDropdownProps.Items;
  open: (action: string) => void;
  modal: ReactNode;
} {
  const navigate = useNavigate();
  // The dialog keeps the request it was opened for, whatever the list selects later
  const [opened, setOpened] = useState<{ dialog: RequestDialog; request: SpotRequest } | null>(
    null,
  );
  const close = () => setOpened(null);

  let modal: ReactNode = null;
  if (opened?.dialog === 'modify') {
    modal = <ModifyTargetCapacityModal request={opened.request} onDismiss={close} />;
  } else if (opened?.dialog === 'cancel') {
    modal = <CancelSpotRequestModal request={opened.request} onDismiss={close} />;
  } else if (opened?.dialog === 'tags') {
    modal = (
      <ManageTagsModal
        resourceId={opened.request.requestId}
        tags={opened.request.tags}
        invalidates={['spot-requests']}
        onDismiss={close}
      />
    );
  }

  return {
    items: [
      { id: 'view', text: 'View details', disabled: !request },
      {
        id: 'modify',
        text: 'Modify target capacity',
        disabled: !request || !canModifyCapacity(request),
        disabledReason:
          request && !canModifyCapacity(request)
            ? 'Only an active fleet that maintains its target capacity can change it.'
            : undefined,
      },
      { id: 'cancel', text: 'Cancel request', disabled: !request || !canCancel(request) },
      { id: 'tags', text: 'Manage tags', disabled: !request },
    ],
    open: (action) => {
      if (!request) return;
      if (action === 'view') navigate(spotRequestPaths.detail(request.requestId));
      else setOpened({ dialog: action as RequestDialog, request });
    },
    modal,
  };
}
