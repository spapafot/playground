import Box from '@cloudscape-design/components/box';

import { EMPTY_VALUE } from '../../../config';

export function HostedZoneNameServers({ nameServers }: { nameServers: readonly string[] }) {
  if (nameServers.length === 0) return EMPTY_VALUE;
  return nameServers.map((nameServer) => (
    <Box key={nameServer} variant="div">
      {nameServer}
    </Box>
  ));
}
