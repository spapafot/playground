import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { REPLICA_REGION_OPTIONS } from '../../secretsmanager/replica-regions';
import { applicationsPaths } from '../applications/applications-paths';
import type { UserPoolDetail } from '../cognito-types';
import { EssentialsPlanNote } from '../components/EssentialsPlanNote';
import { poolsPaths } from '../pools/pools-paths';
import { useCreateReplica } from './replicas-queries';
import type { UserPoolReplica } from './replicas-types';

const MULTI_REGION_KEY_ARN = /:key\/mrk-/;
const REGION_LABEL = 'Select an AWS Region to create replica user pool';

function Step({
  title,
  isDone,
  children,
}: {
  title: ReactNode;
  isDone: boolean;
  children: ReactNode;
}) {
  return (
    <SpaceBetween size="xs">
      <SpaceBetween direction="horizontal" size="l">
        <Box fontWeight="bold">{title}</Box>
        <StatusIndicator type={isDone ? 'success' : 'pending'}>
          {isDone ? 'Completed' : 'Pending'}
        </StatusIndicator>
      </SpaceBetween>
      {children}
    </SpaceBetween>
  );
}

function CreateReplica({
  poolId,
  replicas,
  disabled,
}: {
  poolId: string;
  replicas: UserPoolReplica[];
  disabled: boolean;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createReplica = useCreateReplica(poolId);
  const [region, setRegion] = useState<SelectProps.Option | null>(null);
  const options = REPLICA_REGION_OPTIONS.filter(
    ({ code }) => !replicas.some(({ regionName }) => regionName === code),
  ).map(({ code, name }) => ({ value: code, label: name, description: code }));

  function create(): void {
    if (!region?.value) return;
    createReplica.mutate(region.value, {
      onSuccess: () => {
        setRegion(null);
        notify({
          type: 'success',
          content: `Creating a replica user pool in ${region.label ?? region.value}.`,
        });
      },
      onError: (error) => reportError(error, 'Failed to create replica user pool'),
    });
  }

  return (
    <SpaceBetween size="xs">
      <Select
        ariaLabel={REGION_LABEL}
        placeholder="Choose Region"
        filteringType="auto"
        expandToViewport
        disabled={disabled || createReplica.isPending}
        options={options}
        selectedOption={region}
        onChange={({ detail }) => setRegion(detail.selectedOption)}
      />
      <Button
        disabled={disabled || region === null}
        loading={createReplica.isPending}
        onClick={create}
      >
        Create
      </Button>
    </SpaceBetween>
  );
}

/** "Get started" of the captured page; the three steps show what the pool already has. */
export function ReplicationSteps({
  pool,
  replicas,
}: {
  pool: UserPoolDetail;
  replicas: UserPoolReplica[];
}) {
  const navigate = useNavigate();
  const { keyType, kmsKeyArn } = pool.keyConfiguration;
  const hasOwnKey = keyType === 'CUSTOMER_MANAGED_KEY';
  const isLite = pool.tier === 'LITE';
  return (
    <Container header={<Header variant="h2">Get started</Header>}>
      <ColumnLayout columns={2} variant="text-grid">
        <Step title="Step 1" isDone={hasOwnKey}>
          <Box>Configure your user pool encryption with a multi-Region customer managed key.</Box>
          <Button
            ariaLabel="Configure encryption"
            onClick={() => navigate(poolsPaths.editEncryption(pool.id))}
          >
            Configure
          </Button>
          {hasOwnKey && !MULTI_REGION_KEY_ARN.test(kmsKeyArn ?? '') && (
            <Alert type="info">
              The user pool has a single-Region key. The emulator accepts it, but AWS needs a
              multi-Region key.
            </Alert>
          )}
        </Step>
        <Step
          title={
            <>
              Step 2 <i>- optional</i>
            </>
          }
          isDone={pool.issuerType === 'UPDATED'}
        >
          <Box>
            Configure your user pool to serve OIDC issuer endpoints from an additional Region.
            Update the <b>Issuer type</b> to <b>Updated</b> in the configuration of your user pool
            domain services.
          </Box>
          <Button
            ariaLabel="Configure issuer type"
            onClick={() => navigate(applicationsPaths.editIssuer(pool.id))}
          >
            Configure
          </Button>
        </Step>
        <Step title="Step 3" isDone={replicas.some(({ role }) => role === 'SECONDARY')}>
          <Box>{REGION_LABEL}</Box>
          {isLite && <EssentialsPlanNote poolId={pool.id} />}
          <CreateReplica poolId={pool.id} replicas={replicas} disabled={!hasOwnKey || isLite} />
        </Step>
      </ColumnLayout>
    </Container>
  );
}
