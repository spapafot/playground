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
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { LATEST_VERSION } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { useAlias } from '../lambda-queries';
import { formatAliasVersions } from './alias-format';
import { DeleteAliasModal } from './DeleteAliasModal';

/** Built without a capture: the alias's settings with Edit and Delete. */
export function AliasDetailPage() {
  const { name: functionName = '', alias: aliasName = '' } = useParams();
  const navigate = useNavigate();
  const { data: alias, error, isPending, refetch } = useAlias(functionName, aliasName);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Alias not found"
        message={`The alias ${aliasName} of the function ${functionName} does not exist.`}
        backHref={lambdaPaths.function(functionName, 'aliases')}
        backText="Go to Aliases"
      />
    );
  }

  const versionHref = (version: string) =>
    version === LATEST_VERSION
      ? lambdaPaths.function(functionName)
      : lambdaPaths.version(functionName, version);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => navigate(lambdaPaths.editAlias(functionName, aliasName))}>
                Edit
              </Button>
              <Button onClick={() => setIsDeleteOpen(true)}>Delete</Button>
            </SpaceBetween>
          }
        >
          {aliasName}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert error={error} resourceLabel="alias" onRetry={() => void refetch()} />
        )}
        {isPending && <LoadingState text="Loading alias" />}
        {alias && (
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Alias configuration" />}>
                Alias configuration
              </Header>
            }
          >
            <KeyValuePairs
              columns={2}
              items={[
                { label: 'Name', value: alias.name },
                {
                  label: 'Alias ARN',
                  value: <CopyableValue label="Alias ARN" value={alias.aliasArn} />,
                },
                { label: 'Description', value: alias.description || EMPTY_VALUE },
                {
                  label: 'Version',
                  value: (
                    <RouterLink href={versionHref(alias.functionVersion)}>
                      {alias.functionVersion}
                    </RouterLink>
                  ),
                },
                { label: 'Weighted versions', value: formatAliasVersions(alias) },
                {
                  label: 'Function',
                  value: (
                    <RouterLink href={lambdaPaths.function(functionName)}>
                      {functionName}
                    </RouterLink>
                  ),
                },
              ]}
            />
          </Container>
        )}
      </SpaceBetween>
      {isDeleteOpen && (
        <DeleteAliasModal
          functionName={functionName}
          aliasName={aliasName}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={() => navigate(lambdaPaths.function(functionName, 'aliases'))}
        />
      )}
    </ContentLayout>
  );
}
