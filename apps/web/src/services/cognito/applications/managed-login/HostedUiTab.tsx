import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { JsonBlock } from '../../../../components/JsonBlock';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { formatCognitoDateTime } from '../../cognito-format';
import { applicationsPaths } from '../applications-paths';
import { useUiCustomization } from '../applications-queries';
import { HostedUiLogo } from './HostedUiLogo';

/** Built without a capture: the classic CSS for every app client (GetUICustomization ALL). */
export function HostedUiTab({ poolId }: { poolId: string }) {
  const navigate = useNavigate();
  const { data: customization, error, isPending, refetch } = useUiCustomization(poolId);
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Hosted UI (classic) customization" />}
            description="The CSS that the classic hosted UI applies to the sign-in pages of every app client in this user pool."
            actions={
              <Button
                ariaLabel="Edit Hosted UI (classic) customization"
                disabled={!customization || customization.requiresDomain}
                onClick={() => navigate(applicationsPaths.editHostedUi(poolId))}
              >
                Edit
              </Button>
            }
          >
            Hosted UI (classic) customization
          </Header>
        }
      >
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="hosted UI customization"
            onRetry={() => void refetch()}
          />
        )}
        {isPending && <Spinner />}
        {customization?.requiresDomain && (
          <Alert type="info">
            The classic hosted UI needs a domain. Add a domain to this user pool to customize it.
          </Alert>
        )}
        {customization && !customization.requiresDomain && (
          <SpaceBetween size="m">
            <KeyValuePairs
              items={[
                {
                  label: 'Last updated time',
                  value: formatCognitoDateTime(customization.lastModifiedDate),
                },
              ]}
            />
            {customization.css ? (
              <JsonBlock text={customization.css} label="CSS" showCopyButton />
            ) : (
              <Box color="text-status-inactive">No CSS customization.</Box>
            )}
          </SpaceBetween>
        )}
      </Container>
      {customization && !customization.requiresDomain && (
        <HostedUiLogo poolId={poolId} customization={customization} />
      )}
    </SpaceBetween>
  );
}
