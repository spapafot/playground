import Alert from '@cloudscape-design/components/alert';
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
import type { FirewallRule, InstanceDetail } from '../instances-types';
import { type FirewallFamily, type KeyedFirewallRow, rowsFor } from './firewall-rules';
import { FirewallRuleEditor } from './FirewallRuleEditor';
import { FirewallTable } from './FirewallTable';
import { AttachStaticIpModal, DetachStaticIpModal } from './StaticIpModals';

function copyable(label: string, value: string | null | undefined) {
  return value ? <CopyableValue label={label} value={value} /> : orDash(value);
}

/** The open rule dialog: its row, null for a new one, and the rules that it was opened with. */
interface EditedRule {
  family: FirewallFamily;
  row: KeyedFirewallRow | null;
  rules: readonly FirewallRule[];
}

/** The family that an instance with one kind of address has no address of. */
function missingFamily(ipAddressType: string | null): FirewallFamily | null {
  if (ipAddressType === 'ipv4') return 'ipv6';
  return ipAddressType === 'ipv6' ? 'ipv4' : null;
}

/** An instance that lost an address keeps the rules for it, until a save has to leave them out. */
function UnusedRulesAlert({
  family,
  rules,
}: {
  family: FirewallFamily;
  rules: readonly FirewallRule[];
}) {
  if (rowsFor(rules, family).length === 0) return null;
  const [unused, used] = family === 'ipv6' ? ['IPv6', 'IPv4'] : ['IPv4', 'IPv6'];
  return (
    <Alert type="info" header={`${unused} firewall rules are still stored`}>
      They have no effect, as the instance has no public {unused} address. The next change to the{' '}
      {used} firewall deletes them.
    </Alert>
  );
}

/**
 * Networking (built without a capture): IPv4 addresses with the static IP, the IPv4 firewall,
 * then the IPv6 switch with the address, and the IPv6 firewall. An instance with one kind of
 * address has the firewall of that kind only.
 */
export function NetworkingTab({ instance }: { instance: InstanceDetail }) {
  const ports = useInstancePorts(instance.name);
  const staticIps = useStaticIps();
  const setIpAddressType = useSetInstanceIpAddressType<IpAddressType>(instance.ipAddressType);
  const [isAttaching, setAttaching] = useState(false);
  // The name is kept while the modal is open: the refetch after the detach would unmount it
  // before its success message, as the static IP is then no longer attached
  const [detachingName, setDetachingName] = useState<string | null>(null);
  // Not in the table, which goes away when the refetch after a refused save finds that the
  // instance lost its address. The dialog stays then, with the reason.
  const [editedRule, setEditedRule] = useState<EditedRule | null>(null);
  const attachedStaticIp = staticIps.data?.find(
    (staticIp) => staticIp.attachedTo === instance.name,
  );
  const rules = ports.data ?? instance.ports;
  const unusedFamily = missingFamily(instance.ipAddressType);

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
      {unusedFamily && <UnusedRulesAlert family={unusedFamily} rules={rules} />}
      {unusedFamily !== 'ipv4' && (
        <FirewallTable
          instanceName={instance.name}
          family="ipv4"
          rules={rules}
          isLoading={ports.isPending}
          onEdit={(row) => setEditedRule({ family: 'ipv4', row, rules })}
        />
      )}
      <Ipv6NetworkingContainer
        resourceType="instance"
        resourceName={instance.name}
        ipAddressType={instance.ipAddressType}
        setIpAddressType={setIpAddressType}
        turnOffEffect="Turning it off removes the IPv6 address, so DNS records and distributions that use it no longer reach the instance. Turning it on again gives another address."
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
      {unusedFamily !== 'ipv6' && (
        <FirewallTable
          instanceName={instance.name}
          family="ipv6"
          rules={rules}
          isLoading={ports.isPending}
          onEdit={(row) => setEditedRule({ family: 'ipv6', row, rules })}
        />
      )}
      {editedRule && (
        <FirewallRuleEditor
          {...editedRule}
          instanceName={instance.name}
          onDismiss={() => setEditedRule(null)}
        />
      )}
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
