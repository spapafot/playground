import type { UseMutationResult } from '@tanstack/react-query';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../shell/notifications';
import type { IpAddressTypeChange } from '../networking/networking-types';

interface Ipv6NetworkingContainerProps {
  /** Lower-case resource type for the texts, for example "load balancer". */
  resourceType: string;
  resourceName: string;
  /** ipv4, dualstack or ipv6. */
  ipAddressType: string | null;
  setIpAddressType: UseMutationResult<void, ApiError, IpAddressTypeChange>;
  /** What turning IPv6 off breaks, shown at the switch while it is on. */
  turnOffEffect?: string;
  /** Shown under the switch, for example the IPv6 address. */
  children?: ReactNode;
}

/** "IPv6 networking" with its switch (built without a capture). */
export function Ipv6NetworkingContainer({
  resourceType,
  resourceName,
  ipAddressType,
  setIpAddressType,
  turnOffEffect,
  children,
}: Ipv6NetworkingContainerProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const isIpv6Only = ipAddressType === 'ipv6';
  const isOn = isIpv6Only || ipAddressType === 'dualstack';

  const effectWhileOn = isOn ? turnOffEffect : undefined;
  const switchDescription = isIpv6Only
    ? `This ${resourceType} has no IPv4 address, so IPv6 stays on.`
    : effectWhileOn;

  function change(isNowOn: boolean): void {
    const onOrOff = isNowOn ? 'on' : 'off';
    setIpAddressType.mutate(
      { name: resourceName, ipAddressType: isNowOn ? 'dualstack' : 'ipv4' },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Turned ${onOrOff} IPv6 networking for ${resourceName}.`,
          }),
        onError: (error) => reportError(error, `Failed to turn ${onOrOff} IPv6 networking`),
      },
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={`With IPv6 networking the ${resourceType} answers on IPv4 and IPv6. Without it, on IPv4 only.`}
        >
          IPv6 networking
        </Header>
      }
    >
      <SpaceBetween size="m">
        <DoubleClickGuard>
          <Toggle
            checked={isOn}
            disabled={isIpv6Only || setIpAddressType.isPending}
            description={switchDescription}
            onChange={({ detail }) => change(detail.checked)}
          >
            IPv6 networking
          </Toggle>
        </DoubleClickGuard>
        {children}
      </SpaceBetween>
    </Container>
  );
}
