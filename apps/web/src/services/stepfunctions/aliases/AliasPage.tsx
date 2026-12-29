import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { QualifiedExecutions } from '../QualifiedExecutions';
import { formatTime } from '../stepfunctions-format';
import { STATE_MACHINE_TABS, stepFunctionsPaths } from '../stepfunctions-paths';
import { useAlias, useDeleteAlias } from '../stepfunctions-queries';
import type { Alias } from '../stepfunctions-types';
import { AliasNotFound } from './AliasNotFound';

const COLUMNS = 2;

function AliasDetails({ stateMachineName, alias }: { stateMachineName: string; alias: Alias }) {
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs
        columns={COLUMNS}
        items={[
          { label: 'Arn', value: <CopyableValue label="ARN" value={alias.arn} /> },
          { label: 'Creation date', value: formatTime(alias.createdAt) },
          {
            label: 'Routing configuration',
            value: (
              <>
                {alias.routes.map(({ version, weight }) => (
                  <div key={version}>
                    <RouterLink href={stepFunctionsPaths.version(stateMachineName, version)}>
                      Version {version}
                    </RouterLink>
                    : {weight}%
                  </div>
                ))}
              </>
            ),
          },
          { label: 'Last updated', value: formatTime(alias.updatedAt) },
          { label: 'Description', value: alias.description || EMPTY_VALUE },
        ]}
      />
    </Container>
  );
}

/** Built without a capture. */
export function AliasPage() {
  const { stateMachineName = '', aliasName = '' } = useParams();
  const navigate = useNavigate();
  const followLink = useFollowLink();
  const { data: alias, error, refetch } = useAlias(stateMachineName, aliasName);
  const deletion = useDeleteAlias(stateMachineName);
  const [isDeleting, setIsDeleting] = useState(false);
  const isGone = isNotFound(error);

  if (isGone && !isDeleting) {
    return <AliasNotFound stateMachineName={stateMachineName} aliasName={aliasName} />;
  }
  const errorAlert = error && !isGone && (
    <ResourceErrorAlert error={error} resourceLabel="alias" onRetry={() => void refetch()} />
  );
  if (!alias) return errorAlert || <LoadingState text="Loading alias" />;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                href={stepFunctionsPaths.editAlias(stateMachineName, aliasName)}
                onFollow={followLink}
              >
                Edit
              </Button>
              <Button onClick={() => setIsDeleting(true)}>Delete</Button>
            </SpaceBetween>
          }
        >
          Alias: {aliasName}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {errorAlert}
        <AliasDetails stateMachineName={stateMachineName} alias={alias} />
        <QualifiedExecutions
          stateMachineName={stateMachineName}
          qualifier={{ value: aliasName, label: `alias ${aliasName}` }}
        />
      </SpaceBetween>
      {isDeleting && (
        <DeleteResourceModal
          resourceType="alias"
          name={aliasName}
          deletion={deletion}
          variables={aliasName}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() =>
            navigate(stepFunctionsPaths.stateMachine(stateMachineName, STATE_MACHINE_TABS.aliases))
          }
        />
      )}
    </ContentLayout>
  );
}
