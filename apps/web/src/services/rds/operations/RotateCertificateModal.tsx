import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import type { DbInstance } from '../rds-types';
import { formatExpiry } from './operations-format';
import { useRotateInstanceCertificate } from './operations-queries';
import type { CertificateAuthority } from './operations-types';

/** "Schedule" waits for the maintenance window; "Apply now" rotates at once. */
export type RotationTiming = 'schedule' | 'now';

interface RotateCertificateModalProps {
  instance: DbInstance;
  timing: RotationTiming;
  certificates: readonly CertificateAuthority[];
  onDismiss: () => void;
}

function certificateOption(certificate: CertificateAuthority): SelectProps.Option {
  return {
    value: certificate.id,
    label: certificate.isDefaultForNewLaunches ? `${certificate.id} (default)` : certificate.id,
    description: formatExpiry(certificate.validTill),
  };
}

/**
 * Rotates one DB instance's CA (built without a capture, following the AWS documentation's
 * "Schedule" and "Apply now"). The current CA is not offered. Mount it only while open.
 */
export function RotateCertificateModal({
  instance,
  timing,
  certificates,
  onDismiss,
}: RotateCertificateModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const rotate = useRotateInstanceCertificate();
  const options = certificates
    .filter((certificate) => certificate.id !== instance.caCertificateIdentifier)
    .sort(
      (left, right) => Number(right.isDefaultForNewLaunches) - Number(left.isDefaultForNewLaunches),
    )
    .map(certificateOption);
  const [certificateId, setCertificateId] = useState(options[0]?.value ?? '');
  const isNow = timing === 'now';
  const actionLabel = isNow ? 'Apply now' : 'Schedule';

  function confirm(): void {
    rotate.mutate(
      { instanceId: instance.id, certificateId, applyImmediately: isNow },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: isNow
              ? `Rotating the certificate of ${instance.id} to ${certificateId}.`
              : `Scheduled the certificate rotation of ${instance.id} to ${certificateId}.`,
          });
          onDismiss();
        },
        onError: (error) =>
          reportError(error, `Failed to rotate the certificate of ${instance.id}`),
      },
    );
  }

  return (
    <Modal
      visible
      header={`Rotate certificate for ${instance.id}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button
                variant="primary"
                disabled={certificateId === ''}
                loading={rotate.isPending}
                onClick={confirm}
              >
                {actionLabel}
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <FormField
          label="Certificate authority"
          description={`Current certificate authority: ${instance.caCertificateIdentifier ?? EMPTY_VALUE}`}
          controlId="rds-rotate-certificate"
        >
          <Select
            controlId="rds-rotate-certificate"
            options={options}
            selectedOption={options.find((option) => option.value === certificateId) ?? null}
            empty="No other certificate authorities"
            onChange={({ detail }) => setCertificateId(detail.selectedOption.value ?? '')}
          />
        </FormField>
        <Box>
          {isNow
            ? 'The new certificate authority is applied immediately. When your CA certificate is rotated, the operation restarts your DB instance.'
            : `The new certificate authority is applied during the next scheduled maintenance window (${instance.preferredMaintenanceWindow ?? EMPTY_VALUE}).`}
        </Box>
      </SpaceBetween>
    </Modal>
  );
}
