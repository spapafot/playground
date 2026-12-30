import Alert from '@cloudscape-design/components/alert';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { useFollowLink } from '../../../components/RouterLink';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications } from '../../../shell/notifications';
import { route53Paths } from '../route53-paths';
import { useDeleteHostedZone } from '../route53-queries';
import type { HostedZone } from '../route53-types';

const CONFIRMATION_TEXT = 'delete';

interface DeleteHostedZoneModalProps {
  zone: Pick<HostedZone, 'id' | 'name' | 'isPrivate'>;
  onDismiss: () => void;
  onDeleted?: () => void;
}

/** Mount it only while it is open, with the zone in a state of its own. */
export function DeleteHostedZoneModal({ zone, onDismiss, onDeleted }: DeleteHostedZoneModalProps) {
  const { notify } = useNotifications();
  const deletion = useDeleteHostedZone();
  const followLink = useFollowLink();
  const failure = dialogFailure(deletion.error, 'Failed to delete hosted zone');

  function confirmDelete(): void {
    deletion.mutate(zone.id, {
      onSuccess: () => {
        notify({ type: 'success', content: `Hosted zone ${zone.name} was deleted.` });
        onDismiss();
        onDeleted?.();
      },
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete hosted zone ${zone.name}?`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel="To confirm that you want to delete the hosted zone, enter delete in the field."
      confirmLabel="Delete"
      loading={deletion.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <div>
          Delete the hosted zone permanently? This action cannot be undone. Your domain might become
          unavailable {zone.isPrivate ? 'in the associated VPCs' : 'on the internet'}.
        </div>
        <Alert
          type="warning"
          header={`Take these actions to delete hosted zone ${zone.name}`}
          statusIconAriaLabel="Warning"
        >
          Complete the following steps to successfully delete this hosted zone. If you don&apos;t
          complete the steps, the deletion might be blocked by Route 53 service validation.
          <ul>
            <li>Delete all records in this hosted zone, except the default NS and SOA records.</li>
          </ul>
          <Link
            variant="primary"
            href={route53Paths.hostedZone(zone.id)}
            onFollow={(event) => {
              followLink(event);
              // On the page of the zone the link changes nothing, so the dialog has to go
              onDismiss();
            }}
          >
            Go to hosted zone details
          </Link>
        </Alert>
        {failure && <DialogError error={failure} />}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
