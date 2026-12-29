import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Button from '@cloudscape-design/components/button';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../components/RouterLink';
import { ssmPaths } from '../ssm-paths';
import { useParameterStoreSettings } from '../ssm-queries';
import { HIGHER_THROUGHPUT, STANDARD_THROUGHPUT } from './settings-format';

const COLUMNS = 2;

/** The Settings tab, built without a capture. */
export function SettingsContainer() {
  const { data: settings, error, refetch } = useParameterStoreSettings();
  const followLink = useFollowLink();

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="settings" onRetry={() => void refetch()} />
    );
  }
  return (
    <Container
      header={
        <Header
          actions={
            <Button href={ssmPaths.manageSettings} onFollow={followLink}>
              Manage settings
            </Button>
          }
        >
          Settings
        </Header>
      }
    >
      {settings ? (
        <KeyValuePairs
          columns={COLUMNS}
          items={[
            { label: 'Default tier', value: settings.defaultTier },
            {
              label: 'Parameter throughput',
              value: settings.highThroughput ? HIGHER_THROUGHPUT : STANDARD_THROUGHPUT,
            },
          ]}
        />
      ) : (
        <LoadingState text="Loading settings" />
      )}
    </Container>
  );
}
