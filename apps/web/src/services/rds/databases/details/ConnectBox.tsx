import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useHealth } from '../../../../api/queries';
import { CopyableValue } from '../../../../components/CopyableValue';
import { formatEngine } from '../../rds-format';
import { buildConnectInfo, type ConnectTarget } from '../connect-commands';

const HEADER = 'Connect from this machine';

/**
 * Playground only (no console equivalent): the command a client on this machine runs to reach
 * the database's endpoint on the emulator.
 */
export function ConnectBox({ target }: { target: Omit<ConnectTarget, 'caFile'> }) {
  const { data: health } = useHealth();
  const info = buildConnectInfo({ ...target, caFile: health?.caFile });
  if (!info) return null;
  if (info.kind === 'unserved') {
    return (
      <Alert type="info" header={HEADER}>
        The emulator does not serve {formatEngine(target.engine)}. It keeps this database as a
        record, and its endpoint does not accept connections.
      </Alert>
    );
  }

  return (
    <Alert type="info" header={HEADER}>
      <SpaceBetween size="xs">
        <Box variant="p">
          The emulator serves this database on {target.endpoint?.address}:{target.endpoint?.port}.
          Connect with:
        </Box>
        <CopyableValue label="Connection command" value={info.command}>
          <Box variant="code">{info.command}</Box>
        </CopyableValue>
        {info.kind === 'postgres' && (
          <Box variant="small">The emulator refuses unencrypted PostgreSQL logins.</Box>
        )}
        {info.kind === 'postgres' && info.verifyingCommand && (
          <SpaceBetween size="xs">
            <Box variant="p">To also check the certificate of the server, connect with:</Box>
            <CopyableValue
              label="Connection command that checks the certificate"
              value={info.verifyingCommand}
            >
              <Box variant="code">{info.verifyingCommand}</Box>
            </CopyableValue>
          </SpaceBetween>
        )}
      </SpaceBetween>
    </Alert>
  );
}
