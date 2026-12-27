import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useDistributions } from '../networking/networking-queries';
import { useOpenedAttachment } from './use-opened-attachment';
import { attachmentBlocker, toWebAddress } from './web-address-rules';
import { useAttachWebAddress, useTransferWebAddress } from './web-addresses-queries';
import type { WebAddressSummary } from './web-addresses-types';

interface AttachWebAddressModalProps {
  webAddresses: WebAddressSummary[];
  name: string;
  /** Moves an attached web address instead of attaching an unattached one. */
  isTransfer: boolean;
  onDismiss: () => void;
}

/** "Attach to a resource" and "Transfer to another resource" (built without a capture). */
export function AttachWebAddressModal({
  webAddresses,
  name,
  isTransfer,
  onDismiss,
}: AttachWebAddressModalProps) {
  const [distributionName, setDistributionName] = useState<string | null>(null);
  const [isSubmitted, setSubmitted] = useState(false);
  const opened = useOpenedAttachment(webAddresses, name);
  const distributions = useDistributions();
  const attach = useAttachWebAddress();
  const transfer = useTransferWebAddress();
  const { notify } = useNotifications();
  const webAddress = toWebAddress(name);
  const options = (distributions.data ?? []).map((distribution) => {
    const blocker = attachmentBlocker(distribution);
    return {
      value: distribution.name,
      label: distribution.name,
      description: distribution.domainName ?? undefined,
      disabled: blocker !== null,
      disabledReason: blocker ?? undefined,
    };
  });

  function save(): void {
    setSubmitted(true);
    if (!distributionName) return;
    const onSuccess = () => {
      const verb = isTransfer ? 'Transferring' : 'Attaching';
      notify({ type: 'success', content: `${verb} ${webAddress} to ${distributionName}.` });
      onDismiss();
    };
    if (isTransfer) {
      transfer.mutate(
        { name, distributionName, loaded: { resourceArn: opened.resource?.arn ?? null } },
        { onSuccess, onError: (error) => opened.reloadAfter(error) },
      );
    } else {
      attach.mutate({ name, distributionName }, { onSuccess });
    }
  }

  return (
    <FormModal
      header={isTransfer ? 'Transfer to another resource' : 'Attach to a resource'}
      saveLabel={isTransfer ? 'Transfer web address' : 'Attach web address'}
      saving={attach.isPending || transfer.isPending}
      error={
        isTransfer
          ? saveFailure(transfer.error, 'Failed to transfer the web address')
          : saveFailure(attach.error, 'Failed to attach the web address')
      }
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">
          {isTransfer
            ? `${webAddress} is attached to ${opened.resource?.name ?? 'no distribution'}. You can transfer a web address once in 24 hours.`
            : `Choose the distribution that answers on ${webAddress}.`}
        </Box>
        <FormField
          label="Select distribution"
          description="A distribution has one web address, or custom domains instead."
          errorText={isSubmitted && !distributionName ? 'Choose a distribution.' : null}
        >
          <Select
            ariaLabel="Select distribution"
            placeholder="Choose a distribution"
            selectedOption={options.find((option) => option.value === distributionName) ?? null}
            options={options}
            onChange={({ detail }) => setDistributionName(detail.selectedOption.value ?? null)}
            statusType={
              distributions.isPending ? 'loading' : distributions.isError ? 'error' : 'finished'
            }
            loadingText="Loading distributions"
            errorText="The distributions could not be loaded."
            recoveryText="Retry"
            onLoadItems={() => void distributions.refetch()}
            empty="No distributions"
          />
        </FormField>
        {opened.hasChanged && (
          <ChangedElsewhereAlert setting="The attachment">
            {opened.resource
              ? `Transferring again takes it away from ${opened.resource.name}.`
              : 'It is not attached to a distribution now, so attach it instead.'}
          </ChangedElsewhereAlert>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
