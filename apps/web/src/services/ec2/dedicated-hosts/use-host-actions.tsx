import type { ButtonDropdownProps } from '@cloudscape-design/components/button-dropdown';
import { useState, type ReactNode } from 'react';

import { ManageTagsModal } from '../components/ManageTagsModal';
import { canRelease, isReleased } from './dedicated-host-rules';
import type { DedicatedHost } from './dedicated-host-types';
import { ModifyHostModal, ReleaseHostModal } from './DedicatedHostModals';

type HostAction = 'modify' | 'release' | 'tags';

/** The Actions menu of the list and of the detail page, and the dialog that is open. */
export function useHostActions(host: DedicatedHost | undefined): {
  items: ButtonDropdownProps.Items;
  open: (action: string) => void;
  modal: ReactNode;
} {
  // The dialog keeps the host it was opened for, whatever the list selects later
  const [opened, setOpened] = useState<{ action: HostAction; host: DedicatedHost } | null>(null);
  const close = () => setOpened(null);
  const isActive = Boolean(host && !isReleased(host));

  let modal: ReactNode = null;
  if (opened?.action === 'modify') {
    modal = <ModifyHostModal host={opened.host} onDismiss={close} />;
  } else if (opened?.action === 'release') {
    modal = <ReleaseHostModal host={opened.host} onDismiss={close} />;
  } else if (opened?.action === 'tags') {
    modal = (
      <ManageTagsModal
        resourceId={opened.host.hostId}
        tags={opened.host.tags}
        invalidates={['dedicated-hosts']}
        onDismiss={close}
      />
    );
  }

  return {
    items: [
      { id: 'modify', text: 'Modify host', disabled: !isActive },
      {
        id: 'release',
        text: 'Release host',
        disabled: !host || !canRelease(host),
        disabledReason: host && isActive ? 'Terminate the instances on the host first.' : undefined,
      },
      { id: 'tags', text: 'Manage tags', disabled: !host },
    ],
    open: (action) => {
      if (host) setOpened({ action: action as HostAction, host });
    },
    modal,
  };
}
