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
import { formatIpAddressType, orDash } from '../instances-format';
import { useInstancePorts, useStaticIps } from '../instances-queries';
import type { InstanceDetail } from '../instances-types';
import { FirewallTable } from './FirewallTable';
import { AttachStaticIpModal, DetachStaticIpModal } from './StaticIpModals';

function copyable(label: string, value: string | null | undefined) {
  return value ? <CopyableValue label={label} value={value} /> : orDash(value);
}

/**
 * Networking (built without a capture): IPv4 addresses with the static IP, the IPv4 firewall,
 * then the IPv6 addresses and the IPv6 firewall.
 */
export function NetworkingTab({ instance }: { instance: InstanceDetail }) {
  const ports = useInstancePorts(instance.name);
  const staticIps = useStaticIps();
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
                <Button disabled={staticIps.isPending} onClick={() => setAttaching(true)}>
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
      <Container
        header={
          <Header
            variant="h2"
            description="IPv6 addresses are public and accessible to the internet."
          >
            IPv6 networking
          </Header>
        }
      >
        <KeyValuePairs
          columns={3}
          items={[
            {
              label: 'IPv6 address',
              value:
                instance.ipv6Addresses.length > 0
                  ? copyable('IPv6 address', instance.ipv6Addresses.join(', '))
                  : orDash(null),
            },
            { label: 'Network type', value: formatIpAddressType(instance.ipAddressType) },
          ]}
        />
      </Container>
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
