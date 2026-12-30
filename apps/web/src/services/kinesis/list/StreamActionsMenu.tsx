import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';

import { useFollowLink } from '../../../components/RouterLink';
import { firehosePaths } from '../../firehose/firehose-paths';
import { kinesisPaths } from '../kinesis-paths';
import { isActive } from '../kinesis-queries';
import type { DataStreamListItem } from '../kinesis-types';

const NO_STREAM_REASON = 'Select a data stream.';
const NOT_ACTIVE_REASON = 'Wait until the data stream is active.';
const PROVISIONED_REASON = 'Only an on-demand stream has a strategy.';
const DELETE_ID = 'delete';

type LinkId =
  | 'edit-capacity-mode'
  | 'edit-maximum-record-size'
  | 'edit-record-distribution-strategy'
  | 'edit-data-retention-period'
  | 'sharing-policy'
  | 'create-firehose-stream';

const LINKS: ReadonlyArray<{ id: LinkId; text: string; href: (name: string) => string }> = [
  {
    id: 'edit-capacity-mode',
    text: 'Edit capacity mode',
    href: (name) => kinesisPaths.edit(name, 'edit-capacity-mode'),
  },
  {
    id: 'edit-maximum-record-size',
    text: 'Edit maximum record size',
    href: (name) => kinesisPaths.edit(name, 'edit-maximum-record-size'),
  },
  {
    id: 'edit-record-distribution-strategy',
    text: 'Edit record distribution strategy',
    href: (name) => kinesisPaths.edit(name, 'edit-record-distribution-strategy'),
  },
  {
    id: 'edit-data-retention-period',
    text: 'Edit data retention period',
    href: (name) => kinesisPaths.edit(name, 'edit-data-retention-period'),
  },
  {
    id: 'sharing-policy',
    text: 'Create sharing policy',
    href: (name) => kinesisPaths.sharingPolicy(name),
  },
  {
    id: 'create-firehose-stream',
    text: 'Create a Firehose stream',
    href: (name) => firehosePaths.createFromDataStream(name),
  },
];

function disabledReason(stream: DataStreamListItem | undefined, id: LinkId): string | undefined {
  if (!stream) return NO_STREAM_REASON;
  if (!isActive(stream)) return NOT_ACTIVE_REASON;
  return id === 'edit-record-distribution-strategy' && stream.capacityMode === 'PROVISIONED'
    ? PROVISIONED_REASON
    : undefined;
}

interface StreamActionsMenuProps {
  stream: DataStreamListItem | undefined;
  onDelete: (stream: DataStreamListItem) => void;
}

export function StreamActionsMenu({ stream, onDelete }: StreamActionsMenuProps) {
  const followLink = useFollowLink();

  const items: ButtonDropdownProps.Item[] = LINKS.map(({ id, text, href }) => {
    const reason = disabledReason(stream, id);
    return {
      id,
      text: id === 'sharing-policy' && stream?.hasSharingPolicy ? 'Edit sharing policy' : text,
      ...(stream && !reason
        ? { href: href(stream.name) }
        : { disabled: true, disabledReason: reason }),
    };
  });
  const isDeleting = stream?.status === 'DELETING';
  items.push({
    id: DELETE_ID,
    text: 'Delete',
    ...((!stream || isDeleting) && {
      disabled: true,
      disabledReason: stream ? 'The data stream is already being deleted.' : NO_STREAM_REASON,
    }),
  });

  return (
    <ButtonDropdown
      items={items}
      onItemFollow={followLink}
      onItemClick={({ detail }) => {
        if (stream && detail.id === DELETE_ID) onDelete(stream);
      }}
    >
      Actions
    </ButtonDropdown>
  );
}
