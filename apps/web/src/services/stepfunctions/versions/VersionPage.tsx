import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatEnabled } from '../../../utils/format';
import { DefinitionContainer } from '../details/DefinitionContainer';
import { LoggingConfiguration } from '../details/LoggingConfiguration';
import { EncryptionValue } from '../EncryptionValue';
import { IamRoleValue } from '../IamRoleValue';
import { QualifiedExecutions } from '../QualifiedExecutions';
import { formatTime, stateMachineTypeLabel } from '../stepfunctions-format';
import { STATE_MACHINE_TABS, stepFunctionsPaths } from '../stepfunctions-paths';
import { useDeleteVersion, useVersion } from '../stepfunctions-queries';
import type { VersionDetail } from '../stepfunctions-types';

const COLUMNS = 2;

function VersionDetails({ version }: { version: VersionDetail }) {
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs
        columns={COLUMNS}
        items={[
          { label: 'Arn', value: <CopyableValue label="ARN" value={version.arn} /> },
          { label: 'Type', value: stateMachineTypeLabel(version.type) },
          { label: 'IAM role ARN', value: <IamRoleValue roleArn={version.roleArn} /> },
          { label: 'Creation date', value: formatTime(version.createdAt) },
          { label: 'Encryption', value: <EncryptionValue kmsKeyId={version.kmsKeyId} /> },
          { label: 'X-Ray tracing', value: formatEnabled(version.isTracingEnabled) },
          { label: 'Description', value: version.description || EMPTY_VALUE },
        ]}
      />
    </Container>
  );
}

/** Built without a capture. */
export function VersionPage() {
  const { stateMachineName = '', version: versionNumber = '' } = useParams();
  const navigate = useNavigate();
  const { data: version, error, refetch } = useVersion(stateMachineName, versionNumber);
  const deletion = useDeleteVersion(stateMachineName);
  const [isDeleting, setIsDeleting] = useState(false);
  const isGone = isNotFound(error);
  const versionsPath = stepFunctionsPaths.stateMachine(
    stateMachineName,
    STATE_MACHINE_TABS.versions,
  );

  if (isGone && !isDeleting) {
    return (
      <NotFoundState
        title="Version not found"
        message={`The state machine ${stateMachineName} has no version ${versionNumber}.`}
        backHref={versionsPath}
        backText="Back to versions"
      />
    );
  }
  const errorAlert = error && !isGone && (
    <ResourceErrorAlert error={error} resourceLabel="version" onRetry={() => void refetch()} />
  );
  if (!version) return errorAlert || <LoadingState text="Loading version" />;

  return (
    <ContentLayout
      header={
        <Header variant="h1" actions={<Button onClick={() => setIsDeleting(true)}>Delete</Button>}>
          Version: {versionNumber}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {errorAlert}
        <VersionDetails version={version} />
        <Tabs
          ariaLabel="Version"
          tabs={[
            {
              id: 'executions',
              label: 'Executions',
              content: (
                <QualifiedExecutions
                  stateMachineName={stateMachineName}
                  qualifier={{ value: versionNumber, label: `version ${versionNumber}` }}
                />
              ),
            },
            {
              id: 'logging',
              label: 'Logging',
              content: <LoggingConfiguration logging={version.logging} />,
            },
            {
              id: 'definition',
              label: 'Definition',
              content: <DefinitionContainer definition={version.definition} />,
            },
          ]}
        />
      </SpaceBetween>
      {isDeleting && (
        <DeleteResourceModal
          resourceType="version"
          name={versionNumber}
          deletion={deletion}
          variables={versionNumber}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(versionsPath)}
        />
      )}
    </ContentLayout>
  );
}
