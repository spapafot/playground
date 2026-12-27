import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { CopyableValue } from '../../../../components/CopyableValue';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { lightsailPaths } from '../../lightsail-paths';
import { Ipv6NetworkingContainer } from '../../components/Ipv6NetworkingContainer';
import type { IpAddressType } from '../../networking/networking-types';
import { orDash } from '../instances-format';
import { useInstancePorts, useSetInstanceIpAddressType, useStaticIps } from '../instances-queries';
import type { InstanceDetail } from '../instances-types';
import { FirewallTable } from './FirewallTable';
import { AttachStaticIpModal, DetachStaticIpModal } from './StaticIpModals';

function copyable(label: string, value: string | null | undefined) {
  return value ? <CopyableValue label={label} value={value} /> : orDash(value);
}

/**
 * Networking (built without a capture): IPv4 addresses with the static IP, the IPv4 firewall,
 * then the IPv6 switch with the address, and the IPv6 firewall.
 */
export function NetworkingTab({ instance }: { instance: InstanceDetail }) {
  const ports = useInstancePorts(instance.name);
  const staticIps = useStaticIps();
  const setIpAddressType = useSetInstanceIpAddressType<IpAddressType>(instance.ipAddressType);
  const [isAttaching, setAttaching] = useState(false);
  // The name is kept while the modal is open: the refetch after the detach would unmount it
  // before its success message, as the static IP is then no longer attached
  const [detachingName, setDetachingName] = useState<string | null>(null);
  const attachedStaticIp = staticIps.data?.find(
    (staticIp) => staticIp.attachedTo === instance.name,
  );
  const rules = ports.data ?? instance.ports;

  return (
    <SpaceBetween size="l">
      {ports.error && (
        <ResourceErrorAlert
          error={ports.error}
          resourceLabel="the firewall rules"
          onRetry={() => void ports.refetch()}
        />
      )}
      <Container
        header={
          <Header
            variant="h2"
            description="The public IP address of your instance is accessible to the internet. The private IP address is accessible only to other resources in your Lightsail account."
            actions={
              attachedStaticIp ? (
                <Button onClick={() => setDetachingName(attachedStaticIp.name)}>
                  Detach static IP
                </Button>
              ) : (
                <Button
                  disabled={staticIps.isPending || instance.ipAddressType === 'ipv6'}
                  disabledReason={
                    instance.ipAddressType === 'ipv6'
                      ? 'An IPv6-only instance has no public IPv4 address, so it can have no static IP.'
                      : undefined
                  }
                  onClick={() => setAttaching(true)}
                >
                  Attach static IP
                </Button>
              )
            }
          >
            IPv4 networking
          </Header>
        }
      >
        <KeyValuePairs
          columns={3}
          items={[
            {
              label: 'Public IPv4 address',
              value: copyable('Public IPv4 address', instance.publicIpAddress),
            },
            {
              label: 'Static IP',
              value: attachedStaticIp ? (
                <RouterLink href={lightsailPaths.staticIp(attachedStaticIp.name)}>
                  {attachedStaticIp.name}
                </RouterLink>
              ) : (
                'Not attached'
              ),
            },
            {
              label: 'Private IPv4 address',
              value: copyable('Private IPv4 address', instance.privateIpAddress),
            },
          ]}
        />
      </Container>
      <FirewallTable
        instanceName={instance.name}
        family="ipv4"
        rules={rules}
        isLoading={ports.isPending}
      />
      <Ipv6NetworkingContainer
        resourceType="instance"
        resourceName={instance.name}
        ipAddressType={instance.ipAddressType}
        setIpAddressType={setIpAddressType}
      >
        <KeyValuePairs
          items={[
            {
              label: 'IPv6 address',
              value: copyable('IPv6 address', instance.ipv6Addresses.join(', ')),
            },
          ]}
        />
      </Ipv6NetworkingContainer>
      <FirewallTable
        instanceName={instance.name}
        family="ipv6"
        rules={rules}
        isLoading={ports.isPending}
      />
      {isAttaching && (
        <AttachStaticIpModal
          instanceName={instance.name}
          staticIps={staticIps.data ?? []}
          onDismiss={() => setAttaching(false)}
        />
      )}
      {detachingName && (
        <DetachStaticIpModal
          instanceName={instance.name}
          staticIpName={detachingName}
          onDismiss={() => setDetachingName(null)}
        />
      )}
    </SpaceBetween>
  );
}
