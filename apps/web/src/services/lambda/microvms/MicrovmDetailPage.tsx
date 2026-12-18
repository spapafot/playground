import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { QueryState } from '../components/QueryState';
import { roleNameFromArn } from '../lambda-format';
import { externalPaths, lambdaPaths } from '../lambda-paths';
import { useMicrovm, type MicrovmDetail } from './microvms-api';
import { MicrovmActions } from './MicrovmActions';
import { MicrovmState } from './MicrovmState';
import { NetworkValue } from './NetworkValue';
import { TokenModal, type TokenKind } from './TokenModal';

const SHELL_CONNECTOR = ':SHELL_INGRESS';
const LIVE_STATES = new Set(['PENDING', 'RUNNING', 'SUSPENDED']);

function hasShellAccess(microvm: MicrovmDetail): boolean {
  return microvm.ingressNetworkConnectors.some((arn) => arn.endsWith(SHELL_CONNECTOR));
}

function formatIdlePolicy(microvm: MicrovmDetail): string {
  const policy = microvm.idlePolicy;
  if (!policy) return 'Never suspends';
  const resume = policy.autoResumeEnabled ? ', resumes on a request' : '';
  return `Suspends after ${policy.maxIdleDurationSeconds} sec idle, terminates after ${policy.suspendedDurationSeconds} sec suspended${resume}`;
}

function MicrovmDetails({ microvm }: { microvm: MicrovmDetail }) {
  const roleName = microvm.executionRoleArn ? roleNameFromArn(microvm.executionRoleArn) : null;
  return (
    <Container header={<Header variant="h2">MicroVM details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'State', value: <MicrovmState state={microvm.state} /> },
          { label: 'State reason', value: microvm.stateReason ?? EMPTY_VALUE },
          {
            label: 'Endpoint',
            value: microvm.url ? (
              <CopyableValue label="Endpoint" value={microvm.url} />
            ) : (
              EMPTY_VALUE
            ),
          },
          {
            label: 'Image',
            value: microvm.imageName ? (
              <RouterLink href={lambdaPaths.microvmImage(microvm.imageName)}>
                {microvm.imageName}
              </RouterLink>
            ) : (
              EMPTY_VALUE
            ),
          },
          { label: 'Image version', value: microvm.imageVersion ?? EMPTY_VALUE },
          {
            label: 'Execution role',
            value: roleName ? (
              <RouterLink href={externalPaths.iamRole(roleName)}>{roleName}</RouterLink>
            ) : (
              EMPTY_VALUE
            ),
          },
          {
            label: 'Maximum duration',
            value:
              microvm.maximumDurationInSeconds === null
                ? EMPTY_VALUE
                : `${microvm.maximumDurationInSeconds} sec`,
          },
          { label: 'Idle policy', value: formatIdlePolicy(microvm) },
          { label: 'Shell access', value: hasShellAccess(microvm) ? 'Yes' : 'No' },
          { label: 'Outbound network', value: <NetworkValue arn={microvm.networkConnectorArn} /> },
          { label: 'Started', value: formatDateTime(microvm.startedAt) },
          { label: 'Terminated', value: formatDateTime(microvm.terminatedAt) },
        ]}
      />
    </Container>
  );
}

function AccessContainer({ microvm }: { microvm: MicrovmDetail }) {
  const [tokenKind, setTokenKind] = useState<TokenKind | null>(null);
  const isLive = LIVE_STATES.has(microvm.state);
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Requests to the endpoint need a token in their headers."
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              {hasShellAccess(microvm) && (
                <Button disabled={!isLive} onClick={() => setTokenKind('shell')}>
                  Create shell token
                </Button>
              )}
              <Button disabled={!isLive} onClick={() => setTokenKind('http')}>
                Create auth token
              </Button>
            </SpaceBetween>
          }
        >
          Access
        </Header>
      }
    >
      <Box color="text-body-secondary">
        {isLive
          ? 'Create an auth token for HTTP requests to the endpoint, or a shell token to run commands.'
          : 'This MicroVM no longer takes requests.'}
      </Box>
      {tokenKind && microvm.url && (
        <TokenModal
          kind={tokenKind}
          microvmId={microvm.id}
          url={microvm.url}
          onDismiss={() => setTokenKind(null)}
        />
      )}
    </Container>
  );
}

export function MicrovmDetailPage() {
  const { microvm: id = '' } = useParams();
  const query = useMicrovm(id);
  return (
    <QueryState
      query={query}
      resourceLabel="MicroVM"
      notFound={{ name: id, backHref: lambdaPaths.microvms, backText: 'Go to MicroVMs' }}
    >
      {(microvm) => (
        <SpaceBetween size="l">
          <Header variant="h1" actions={<MicrovmActions microvm={microvm} />}>
            {microvm.id}
          </Header>
          <MicrovmDetails microvm={microvm} />
          <AccessContainer microvm={microvm} />
        </SpaceBetween>
      )}
    </QueryState>
  );
}
