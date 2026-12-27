import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { CopyableValue } from '../../../../components/CopyableValue';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { lightsailPaths } from '../../lightsail-paths';
import { orDash } from '../instances-format';
import { useAccessDetails } from '../instances-queries';
import type { InstanceDetail } from '../instances-types';
import { defaultKeyFileName } from '../key-pairs/download-private-key';

const DEFAULT_KEY_PAIR_NAME = 'LightsailDefaultKeyPair';

/** The file the private key was downloaded as: the default key's AWS name, or <name>.pem. */
function keyFileName(instance: InstanceDetail): string {
  const { sshKeyName } = instance;
  return !sshKeyName || sshKeyName === DEFAULT_KEY_PAIR_NAME
    ? defaultKeyFileName(instance.location.regionName)
    : `${sshKeyName}.pem`;
}

function copyable(label: string, value: string | null) {
  return value ? <CopyableValue label={label} value={value} /> : orDash(value);
}

/**
 * Connect (built without a capture): "Connect using your own SSH client" only. The console's
 * browser SSH is left out because nothing listens on the emulator's instance addresses.
 */
export function ConnectTab({ instance }: { instance: InstanceDetail }) {
  const access = useAccessDetails(instance.name);
  const ipAddress = access.data?.ipAddress ?? instance.publicIpAddress;
  const username = access.data?.username ?? instance.username;
  const ipv6Address = access.data?.ipv6Addresses[0] ?? instance.ipv6Addresses[0] ?? null;
  // An IPv6-only instance has no public IPv4 address
  const sshAddress = ipAddress ?? ipv6Address;
  const command =
    sshAddress && username ? `ssh -i ${keyFileName(instance)} ${username}@${sshAddress}` : null;

  return (
    <SpaceBetween size="l">
      <Alert type="info" header="No SSH server in the emulator">
        The emulator gives instances addresses in a documentation range (198.18.0.0/15) and runs no
        SSH server, so these details show what a real instance would use.
      </Alert>
      {access.error && (
        <ResourceErrorAlert
          error={access.error}
          resourceLabel="the connection details"
          onRetry={() => void access.refetch()}
        />
      )}
      <Container
        header={
          <Header
            variant="h2"
            description="Use your own compatible SSH client to connect to your instance using the following credentials."
          >
            Connect using your own SSH client
          </Header>
        }
      >
        <SpaceBetween size="l">
          <KeyValuePairs
            columns={3}
            items={[
              { label: 'Public IPv4 address', value: copyable('Public IPv4 address', ipAddress) },
              {
                label: 'IPv6 address',
                value: copyable('IPv6 address', ipv6Address),
              },
              { label: 'User name', value: copyable('User name', username) },
              {
                label: 'SSH key',
                value: (
                  <SpaceBetween size="xxs">
                    <span>{instance.sshKeyName ?? DEFAULT_KEY_PAIR_NAME}</span>
                    <RouterLink href={lightsailPaths.sshKeys}>Manage SSH keys</RouterLink>
                  </SpaceBetween>
                ),
              },
              { label: 'Protocol', value: (access.data?.protocol ?? 'ssh').toUpperCase() },
              {
                label: 'Example command',
                value: command ? copyable('Example command', command) : orDash(null),
              },
            ]}
          />
          {access.data && access.data.hostKeys.length > 0 && (
            <Table
              variant="embedded"
              header={<Box variant="h3">Host key fingerprints</Box>}
              items={access.data.hostKeys}
              columnDefinitions={[
                { id: 'algorithm', header: 'Algorithm', cell: (key) => orDash(key.algorithm) },
                {
                  id: 'sha256',
                  header: 'SHA-256 fingerprint',
                  cell: (key) => <Box variant="code">{orDash(key.fingerprintSha256)}</Box>,
                },
                {
                  id: 'sha1',
                  header: 'SHA-1 fingerprint',
                  cell: (key) => <Box variant="code">{orDash(key.fingerprintSha1)}</Box>,
                },
              ]}
            />
          )}
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
