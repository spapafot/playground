import type { ButtonDropdownProps } from '@cloudscape-design/components/button-dropdown';
import { useState, type ReactNode } from 'react';

import { ManageTagsModal } from '../components/ManageTagsModal';
import { ExchangeReservedInstancesModal } from './ExchangeReservedInstancesModal';
import { ModifyReservedInstancesModal } from './ModifyReservedInstancesModal';
import { DeleteQueuedModal, RenewReservedInstancesModal } from './QueuedPurchaseModals';
import { useMarketplaceListings } from './reserved-instances-queries';
import {
  deleteQueuedBlocker,
  exchangeBlocker,
  modifyBlocker,
  renewBlocker,
  sellBlocker,
} from './reserved-instances-rules';
import type { ReservedInstances } from './reserved-instances-types';
import { SellReservedInstancesModal } from './SellReservedInstancesModal';

type ReservedInstancesAction = 'modify' | 'sell' | 'exchange' | 'renew' | 'delete' | 'tags';

function dialogOf(
  action: ReservedInstancesAction,
  selection: readonly ReservedInstances[],
  close: () => void,
): ReactNode {
  const [first] = selection;
  if (!first) return null;
  switch (action) {
    case 'modify':
      return <ModifyReservedInstancesModal reservedInstances={selection} onDismiss={close} />;
    case 'exchange':
      return <ExchangeReservedInstancesModal reservedInstances={selection} onDismiss={close} />;
    case 'delete':
      return <DeleteQueuedModal reservedInstances={selection} onDismiss={close} />;
    case 'sell':
      return <SellReservedInstancesModal reservedInstances={first} onDismiss={close} />;
    case 'renew':
      return <RenewReservedInstancesModal reservedInstances={first} onDismiss={close} />;
    case 'tags':
      return (
        <ManageTagsModal
          resourceId={first.reservedInstancesId}
          tags={first.tags}
          invalidates={['reserved-instances']}
          onDismiss={close}
        />
      );
  }
}

/** The Actions menu of the selected purchases, and the dialog that is open. */
export function useReservedInstancesActions(selected: readonly ReservedInstances[]): {
  items: ButtonDropdownProps.Items;
  open: (action: string) => void;
  modal: ReactNode;
} {
  const listings = useMarketplaceListings();
  // The dialog keeps the purchases it was opened for, whatever the list selects later
  const [opened, setOpened] = useState<{
    action: ReservedInstancesAction;
    selection: readonly ReservedInstances[];
  } | null>(null);
  const single = selected.length === 1 ? selected[0] : undefined;

  function item(
    id: ReservedInstancesAction,
    text: string,
    isApplicable: boolean,
    blocker: string | null = null,
  ): ButtonDropdownProps.Item {
    return {
      id,
      text,
      disabled: !isApplicable || blocker !== null,
      disabledReason: isApplicable ? (blocker ?? undefined) : undefined,
    };
  }
  const hasSelection = selected.length > 0;

  return {
    items: [
      item(
        'modify',
        'Modify Reserved Instances',
        hasSelection,
        modifyBlocker(selected, listings.data ?? []),
      ),
      item(
        'sell',
        'Sell Reserved Instances',
        single !== undefined,
        single ? sellBlocker(single, listings.data ?? []) : null,
      ),
      item('exchange', 'Exchange Reserved Instances', hasSelection, exchangeBlocker(selected)),
      item(
        'renew',
        'Renew Reserved Instances',
        single !== undefined,
        single ? renewBlocker(single) : null,
      ),
      item(
        'delete',
        'Delete queued Reserved Instances',
        hasSelection,
        deleteQueuedBlocker(selected),
      ),
      item('tags', 'Manage tags', single !== undefined),
    ],
    open: (action) =>
      setOpened({ action: action as ReservedInstancesAction, selection: [...selected] }),
    modal: opened ? dialogOf(opened.action, opened.selection, () => setOpened(null)) : null,
  };
}
