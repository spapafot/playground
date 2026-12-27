import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useUpdateDatabase } from './databases-queries';
import type { DatabaseSummary } from './databases-types';

/** The Networking tab (built without a capture): public mode, saved as soon as it changes. */
export function NetworkingTab({ database }: { database: DatabaseSummary }) {
  const updateDatabase = useUpdateDatabase();
  const { notify } = useNotifications();
  const reportError = useReportError();

  function setPublicMode(publiclyAccessible: boolean): void {
    updateDatabase.mutate(
      { name: database.name, changes: { publiclyAccessible } },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Public mode of ${database.name} is ${publiclyAccessible ? 'on' : 'off'}.`,
          }),
        onError: (error) => reportError(error, `Failed to change public mode of ${database.name}`),
      },
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Public mode lets clients outside Lightsail connect to your database. When it is off, only your Lightsail resources in the same Region can connect."
        >
          Public mode
        </Header>
      }
    >
      <SpaceBetween size="m">
        <DoubleClickGuard>
          <Toggle
            checked={database.publiclyAccessible}
            disabled={updateDatabase.isPending}
            onChange={({ detail }) => setPublicMode(detail.checked)}
          >
            Public mode
          </Toggle>
        </DoubleClickGuard>
        <Alert type="info">
          The emulator records the setting only: the endpoint stays reachable from this machine
          either way.
        </Alert>
      </SpaceBetween>
    </Container>
  );
}
