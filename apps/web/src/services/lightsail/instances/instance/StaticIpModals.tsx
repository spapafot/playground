import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { resourceNameError } from '../create/create-instance-model';
import { useAllocateStaticIp, useAttachStaticIp, useDetachStaticIp } from '../instances-queries';
import type { StaticIpSummary } from '../instances-types';

type AttachChoice = 'existing' | 'new';

const DEFAULT_STATIC_IP_NAME = 'StaticIp-1';

interface AttachStaticIpModalProps {
  instanceName: string;
  staticIps: readonly StaticIpSummary[];
  onDismiss: () => void;
}

/**
 * "Attach static IP" (built without a capture): attach an unattached static IP, or allocate a new
 * one and attach it. The instance's public IP becomes the static IP.
 */
export function AttachStaticIpModal({
  instanceName,
  staticIps,
  onDismiss,
}: AttachStaticIpModalProps) {
  const unattached = staticIps.filter((staticIp) => !staticIp.isAttached);
  const [choice, setChoice] = useState<AttachChoice>(unattached.length > 0 ? 'existing' : 'new');
  const [selectedName, setSelectedName] = useState<string | null>(unattached[0]?.name ?? null);
  const [newName, setNewName] = useState(DEFAULT_STATIC_IP_NAME);
  const [isSubmitted, setSubmitted] = useState(false);
  const allocate = useAllocateStaticIp();
  const attach = useAttachStaticIp();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const nameError = choice === 'new' ? resourceNameError(newName, 'Enter a static IP name.') : null;
  const options = unattached.map((staticIp) => ({
    value: staticIp.name,
    label: staticIp.name,
    description: staticIp.ipAddress ?? undefined,
  }));

  function attachTo(staticIpName: string): void {
    attach.mutate(
      { staticIpName, instanceName },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Attached the static IP ${staticIpName} to ${instanceName}.`,
          });
          onDismiss();
        },
        onError: (error) => reportError(error, `Failed to attach ${staticIpName}`),
      },
    );
  }

  function confirm(): void {
    setSubmitted(true);
    if (choice === 'existing') {
      if (selectedName) attachTo(selectedName);
      return;
    }
    if (nameError) return;
    allocate.mutate(newName.trim(), {
      onSuccess: (staticIp) => attachTo(staticIp.name),
      onError: (error) => reportError(error, `Failed to create ${newName.trim()}`),
    });
  }

  return (
    <Modal
      visible
      header="Attach static IP"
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
                loading={allocate.isPending || attach.isPending}
                disabled={choice === 'existing' && !selectedName}
                onClick={confirm}
              >
                Attach
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">
          A static IP is a fixed, public IP address that you can attach to an instance. Once it is
          attached, it replaces the instance&apos;s public IPv4 address.
        </Box>
        <RadioGroup
          value={choice}
          onChange={({ detail }) => setChoice(detail.value as AttachChoice)}
          ariaLabel="Static IP"
          items={[
            {
              value: 'existing',
              label: 'Attach an existing static IP',
              disabled: unattached.length === 0,
              description: unattached.length === 0 ? 'Every static IP is attached.' : undefined,
            },
            { value: 'new', label: 'Create a new static IP' },
          ]}
        />
        {choice === 'existing' ? (
          <FormField label="Static IP">
            <Select
              selectedOption={options.find((option) => option.value === selectedName) ?? null}
              onChange={({ detail }) => setSelectedName(detail.selectedOption.value ?? null)}
              options={options}
              ariaLabel="Static IP"
              placeholder="Choose a static IP"
            />
          </FormField>
        ) : (
          <FormField
            label="Static IP name"
            constraintText="Letters, numbers, underscores and hyphens."
            errorText={isSubmitted ? nameError : null}
          >
            <Input
              value={newName}
              onChange={({ detail }) => setNewName(detail.value)}
              ariaLabel="Static IP name"
            />
          </FormField>
        )}
      </SpaceBetween>
    </Modal>
  );
}

interface DetachStaticIpModalProps {
  instanceName: string;
  staticIpName: string;
  onDismiss: () => void;
}

/** Detaching gives the instance a new public IP address; the static IP is kept. */
export function DetachStaticIpModal({
  instanceName,
  staticIpName,
  onDismiss,
}: DetachStaticIpModalProps) {
  const detach = useDetachStaticIp();
  const { notify } = useNotifications();
  const reportError = useReportError();

  function confirm(): void {
    detach.mutate(staticIpName, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Detached the static IP ${staticIpName} from ${instanceName}.`,
        });
        onDismiss();
      },
      onError: (error) => {
        reportError(error, `Failed to detach ${staticIpName}`);
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      header={`Detach ${staticIpName}?`}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={detach.isPending} onClick={confirm}>
                Detach
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      {instanceName} gets a new public IPv4 address. The static IP {staticIpName} is kept, and you
      can attach it again.
    </Modal>
  );
}
