import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { RouterLink } from '../../../../components/RouterLink';
import { useFormFlash } from '../../../../shell/use-form-flash';
import { ResourceStateIndicator } from '../../components/ResourceStateIndicator';
import { lightsailPaths } from '../../lightsail-paths';
import { CreateWebAddressModal } from '../../web-addresses/CreateWebAddressModal';
import { DetachWebAddressModal } from '../../web-addresses/DetachWebAddressModal';
import { toWebAddress, webAddressBlockers } from '../../web-addresses/web-address-rules';
import { useAttachWebAddress, useWebAddresses } from '../../web-addresses/web-addresses-queries';
import type { DistributionSummary, DistributionWebAddress } from '../networking-types';

const TITLE = 'Lightsail web address';

interface AttachedWebAddressProps {
  webAddress: DistributionWebAddress;
  onDetach: () => void;
}

function AttachedWebAddress({ webAddress, onDetach }: AttachedWebAddressProps) {
  const webAddresses = useWebAddresses();
  const listed = webAddresses.data?.find(({ name }) => name === webAddress.name);
  const blocker = listed
    ? webAddressBlockers(listed).detach
    : 'The web address could not be loaded. Refresh the page.';

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The distribution answers on this web address over HTTPS. Manage it on the Lightsail web addresses page."
          actions={
            <Button
              loading={webAddresses.isPending}
              disabled={blocker !== null}
              disabledReason={blocker ?? undefined}
              onClick={onDetach}
            >
              Detach web address
            </Button>
          }
        >
          {TITLE}
        </Header>
      }
    >
      <KeyValuePairs
        columns={2}
        items={[
          {
            label: 'Web address',
            value: (
              <RouterLink href={lightsailPaths.webAddresses}>
                {toWebAddress(webAddress.name)}
              </RouterLink>
            ),
          },
          {
            label: 'Status',
            value: (
              <SpaceBetween size="xxs">
                <ResourceStateIndicator state={webAddress.state} />
                {webAddress.errorDetails}
              </SpaceBetween>
            ),
          },
        ]}
      />
    </Container>
  );
}

function AttachWebAddress({ distribution }: { distribution: DistributionSummary }) {
  const webAddresses = useWebAddresses();
  const attach = useAttachWebAddress();
  const flash = useFormFlash('lightsail-attach-web-address');
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [isCreating, setCreating] = useState(false);
  const options = (webAddresses.data ?? [])
    .filter((webAddress) => webAddressBlockers(webAddress).attach === null)
    .map(({ name, webAddress }) => ({ value: name, label: webAddress }));
  const selectedOption = options.find((option) => option.value === selectedName) ?? null;

  function attachWebAddress(): void {
    if (!selectedOption) return;
    attach.mutate(
      { name: selectedOption.value, distributionName: distribution.name },
      {
        onSuccess: () =>
          flash.reportSuccess(`Attaching ${selectedOption.label} to ${distribution.name}.`),
        onError: (error) => flash.reportFailure(error, `Failed to attach ${selectedOption.label}`),
      },
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Serve the distribution on a name under amazonlightsail.com, without a domain or a certificate of your own."
          actions={<Button onClick={() => setCreating(true)}>Create web address</Button>}
        >
          {TITLE}
        </Header>
      }
    >
      <SpaceBetween direction="horizontal" size="xs" alignItems="end">
        <FormField label="Select web address">
          <Select
            selectedOption={selectedOption}
            onChange={({ detail }) => setSelectedName(detail.selectedOption.value ?? null)}
            options={options}
            ariaLabel="Select web address"
            placeholder="Choose a web address"
            statusType={
              webAddresses.isPending ? 'loading' : webAddresses.isError ? 'error' : 'finished'
            }
            loadingText="Loading web addresses"
            errorText="The web addresses could not be loaded."
            recoveryText="Retry"
            onLoadItems={() => void webAddresses.refetch()}
            empty="No unattached web addresses"
          />
        </FormField>
        <DoubleClickGuard>
          <Button
            variant="primary"
            disabled={!selectedOption}
            loading={attach.isPending}
            onClick={attachWebAddress}
          >
            Attach web address
          </Button>
        </DoubleClickGuard>
      </SpaceBetween>
      {isCreating && (
        <CreateWebAddressModal onCreated={setSelectedName} onDismiss={() => setCreating(false)} />
      )}
    </Container>
  );
}

interface WebAddressContentProps {
  distribution: DistributionSummary;
  onDetach: (name: string) => void;
}

function WebAddressContent({ distribution, onDetach }: WebAddressContentProps) {
  const { webAddress } = distribution;
  if (webAddress) {
    return (
      <AttachedWebAddress webAddress={webAddress} onDetach={() => onDetach(webAddress.name)} />
    );
  }
  if (distribution.certificateName) {
    return (
      <Container header={<Header variant="h2">{TITLE}</Header>}>
        <Box variant="p">
          This distribution uses custom domains. Detach the certificate to attach a web address
          instead.
        </Box>
      </Container>
    );
  }
  return <AttachWebAddress distribution={distribution} />;
}

/**
 * "Lightsail web address" of a distribution (built without a capture). A distribution has a web
 * address or custom domains, not both.
 */
export function WebAddressContainer({ distribution }: { distribution: DistributionSummary }) {
  const webAddresses = useWebAddresses();
  const [detachingName, setDetachingName] = useState<string | null>(null);

  return (
    <>
      <WebAddressContent distribution={distribution} onDetach={setDetachingName} />
      {/* Here, so that it can still say what happened when the web address was detached elsewhere */}
      {detachingName && webAddresses.data && (
        <DetachWebAddressModal
          webAddresses={webAddresses.data}
          name={detachingName}
          onDismiss={() => setDetachingName(null)}
        />
      )}
    </>
  );
}
