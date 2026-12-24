import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import { type ReactNode, useState } from 'react';

import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import type { VpcQueryArea } from '../vpc-query-keys';
import { VpcManageTagsModal } from './VpcManageTagsModal';

/** One item of a resource's Actions menu. It either runs at once or opens a dialog. */
export interface ResourceAction<Resource> {
  id: string;
  text: string;
  /** Why the action cannot run on this resource; the item is disabled with the reason. */
  getDisabledReason?: (resource: Resource) => string | undefined;
  onSelect?: (resource: Resource) => void;
  renderDialog?: (resource: Resource, close: () => void) => ReactNode;
}

interface ResourceActionsProps<Resource> {
  /** The selected row, or the page's resource; the menu is disabled without one. */
  resource: Resource | undefined;
  actions: ReadonlyArray<ResourceAction<Resource>>;
  /** Tells the menu of a tab apart from the page's own, for example "Flow log actions". */
  ariaLabel?: string;
}

interface OpenDialog<Resource> {
  actionId: string;
  resource: Resource;
}

/**
 * The Actions menu of a list and of its details page. An open dialog keeps the resource it was
 * opened for, because the refreshed list drops a deleted row before the dialog reports success.
 */
export function ResourceActions<Resource>({
  resource,
  actions,
  ariaLabel,
}: ResourceActionsProps<Resource>) {
  const [openDialog, setOpenDialog] = useState<OpenDialog<Resource> | null>(null);
  const items: ButtonDropdownProps.Item[] = actions.map((action) => {
    const disabledReason =
      resource === undefined ? undefined : action.getDisabledReason?.(resource);
    return {
      id: action.id,
      text: action.text,
      disabled: resource === undefined || disabledReason !== undefined,
      disabledReason,
    };
  });

  function selectAction(actionId: string): void {
    const action = actions.find((candidate) => candidate.id === actionId);
    if (resource === undefined || action === undefined) return;
    if (action.renderDialog) setOpenDialog({ actionId, resource });
    else action.onSelect?.(resource);
  }

  const dialog =
    openDialog &&
    actions
      .find((action) => action.id === openDialog.actionId)
      ?.renderDialog?.(openDialog.resource, () => setOpenDialog(null));

  return (
    <div>
      <ButtonDropdown
        ariaLabel={ariaLabel}
        disabled={resource === undefined}
        items={items}
        onItemClick={({ detail }) => selectAction(detail.id)}
      >
        Actions
      </ButtonDropdown>
      {dialog}
    </div>
  );
}

/** The "Manage tags" item every VPC resource has. */
export function manageTagsAction<Resource extends { tags: readonly Ec2Tag[] }>(
  getId: (resource: Resource) => string,
  invalidates: readonly VpcQueryArea[],
): ResourceAction<Resource> {
  return {
    id: 'manage-tags',
    text: 'Manage tags',
    renderDialog: (resource, close) => (
      <VpcManageTagsModal
        resourceId={getId(resource)}
        tags={resource.tags}
        invalidates={invalidates}
        onDismiss={close}
      />
    ),
  };
}
