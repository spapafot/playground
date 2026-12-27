import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CopyableValue } from '../../../../components/CopyableValue';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { ResourceStateIndicator } from '../../components/ResourceStateIndicator';
import { formatIpAddressType } from '../networking-format';
import { isDistributionTransitional, useUpdateDistribution } from '../networking-queries';
import type { DistributionSummary } from '../networking-types';

/**
 * "General" (built without a capture): the status, the default domain, the IP address type,
 * and Enable / Disable.
 */
export function GeneralTab({ distribution }: { distribution: DistributionSummary }) {
  const update = useUpdateDistribution();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const isBusy = update.isPending || isDistributionTransitional(distribution.status);

  function setEnabled(isEnabled: boolean): void {
    update.mutate(
      { name: distribution.name, update: { isEnabled } },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: isEnabled
              ? `Enabling the distribution ${distribution.name}.`
              : `Disabling the distribution ${distribution.name}.`,
          }),
        onError: (error) =>
          reportError(error, `Failed to ${isEnabled ? 'enable' : 'disable'} ${distribution.name}`),
      },
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="A disabled distribution keeps its settings but serves no content."
          actions={
            <DoubleClickGuard>
              <Button disabled={isBusy} onClick={() => setEnabled(!distribution.isEnabled)}>
                {distribution.isEnabled ? 'Disable distribution' : 'Enable distribution'}
              </Button>
            </DoubleClickGuard>
          }
        >
          General
        </Header>
      }
    >
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Status', value: <ResourceStateIndicator state={distribution.status} /> },
            {
              label: 'Distribution',
              value: (
                <ResourceStateIndicator state={distribution.isEnabled ? 'Enabled' : 'Disabled'} />
              ),
            },
            {
              label: 'Default domain',
              value: distribution.domainName ? (
                <CopyableValue label="Default domain" value={distribution.domainName} />
              ) : (
                EMPTY_VALUE
              ),
            },
            { label: 'IP address type', value: formatIpAddressType(distribution.ipAddressType) },
            {
              label: 'ARN',
              value: distribution.arn ? (
                <CopyableValue label="ARN" value={distribution.arn} />
              ) : (
                EMPTY_VALUE
              ),
            },
            { label: 'Created', value: formatDateTime(distribution.createdAt) },
          ]}
        />
        <Alert type="info" header="No content delivery in the emulator">
          The default domain ends in .cdn.lightsail.local and does not resolve, so the distribution
          serves no content. Its origin, caching, plan and custom domains change as in Lightsail.
          Metrics are left out: the emulator records none.
        </Alert>
      </SpaceBetween>
    </Container>
  );
}
