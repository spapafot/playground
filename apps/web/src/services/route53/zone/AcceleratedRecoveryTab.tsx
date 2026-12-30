import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications } from '../../../shell/notifications';
import { isRecoveryChanging } from '../route53-queries';
import type { HostedZoneDetail } from '../route53-types';
import { useSetAcceleratedRecovery } from '../zone-features-queries';
import { FeatureStatus } from './FeatureStatus';

const TITLE = 'Accelerated recovery';

interface RecoveryModalProps {
  zone: HostedZoneDetail;
  /** What the user chose when the dialog opened. */
  isEnabling: boolean;
  onDismiss: () => void;
}

/** Built without a capture. */
function RecoveryModal({ zone, isEnabling, onDismiss }: RecoveryModalProps) {
  const { notify } = useNotifications();
  const setRecovery = useSetAcceleratedRecovery(zone.id);
  const action = isEnabling ? 'Enable' : 'Disable';

  function save(): void {
    setRecovery.mutate(isEnabling, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Accelerated recovery of ${zone.name} is being ${action.toLowerCase()}d.`,
        });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header={`${action} accelerated recovery`}
      saveLabel={action}
      saving={setRecovery.isPending}
      error={dialogFailure(
        setRecovery.error,
        `Failed to ${action.toLowerCase()} accelerated recovery`,
      )}
      onSave={save}
      onDismiss={onDismiss}
    >
      <Box>
        {action} accelerated recovery for the hosted zone <b>{zone.name}</b>?{' '}
        {isEnabling
          ? 'You can turn it off again at any time.'
          : 'After an impairment to US East (N. Virginia) you then have to wait to change your records.'}
      </Box>
    </FormModal>
  );
}

export function AcceleratedRecoveryTab({ zone }: { zone: HostedZoneDetail }) {
  const { status, failureReason } = zone.acceleratedRecovery;
  const isEnabled = status.startsWith('ENABL') && status !== 'ENABLE_FAILED';
  // The state changes while the dialog is open, but not what the user asked for
  const [dialog, setDialog] = useState<{ isEnabling: boolean } | null>(null);

  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic={TITLE} />}
            description="Enable the accelerated recovery option to ensure that you can continue to make changes to your public DNS records after an impairment to US East (N. Virginia)."
            actions={
              <Button
                disabled={isRecoveryChanging(status)}
                onClick={() => setDialog({ isEnabling: !isEnabled })}
              >
                {isEnabled ? 'Disable' : 'Enable'}
              </Button>
            }
          >
            {TITLE}
          </Header>
        }
      >
        <KeyValuePairs
          columns={1}
          items={[
            { label: 'Status', value: <FeatureStatus status={status} /> },
            ...(failureReason ? [{ label: 'Failure reason', value: failureReason }] : []),
          ]}
        />
      </Container>
      {dialog && (
        <RecoveryModal
          zone={zone}
          isEnabling={dialog.isEnabling}
          onDismiss={() => setDialog(null)}
        />
      )}
    </>
  );
}
