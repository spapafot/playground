import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { ResourceNotFound } from '../components/ResourceNotFound';
import { StatusCell } from '../../components/StatusCell';
import { useModelNames } from '../components/use-model-names';
import { formatQualityDifference, formatRouterType, resourceStatus } from '../inference-format';
import { inferencePaths } from '../inference-paths';
import { usePromptRouter } from '../inference-queries';
import type { PromptRouter } from '../inference-types';
import { DeletePromptRoutersModal } from './DeletePromptRoutersModal';
import { isMissingResource } from '../../bedrock-errors';

function ModelLine({ arn }: { arn: string }) {
  const names = useModelNames();
  return (
    <div>
      {names.profileModelName(arn)}
      <Box variant="small" color="text-body-secondary" display="block">
        {names.profileName(arn)}
      </Box>
    </div>
  );
}

function RouterContent({ router }: { router: PromptRouter }) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Prompt router details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Name', value: router.name },
            {
              label: 'Prompt router ARN',
              value: <CopyableValue label="Prompt router ARN" value={router.arn} />,
            },
            { label: 'Description', value: router.description ?? EMPTY_VALUE },
            { label: 'Status', value: <StatusCell status={resourceStatus(router.status)} /> },
            { label: 'Type', value: formatRouterType(router.type) },
            { label: 'Created at', value: formatDateTime(router.createdAt) },
            { label: 'Last updated', value: formatDateTime(router.updatedAt) },
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Routing configuration</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            {
              label: 'Models',
              value:
                router.modelArns.length > 0 ? (
                  <SpaceBetween size="xs">
                    {router.modelArns.map((arn) => (
                      <ModelLine key={arn} arn={arn} />
                    ))}
                  </SpaceBetween>
                ) : (
                  EMPTY_VALUE
                ),
            },
            {
              label: 'Fallback model',
              value: router.fallbackModelArn ? (
                <ModelLine arn={router.fallbackModelArn} />
              ) : (
                EMPTY_VALUE
              ),
            },
            {
              label: 'Response quality difference',
              value: formatQualityDifference(router.responseQualityDifference),
            },
          ]}
        />
      </Container>
    </SpaceBetween>
  );
}

/** Built without a capture. Default routers cannot be deleted. */
export function PromptRouterDetailPage() {
  const { routerArn = '' } = useParams();
  const navigate = useNavigate();
  const { data: router, error, isPending, refetch } = usePromptRouter(routerArn);
  const [isDeleting, setIsDeleting] = useState(false);
  const isConfigured = router?.type === 'custom';

  if (isMissingResource(error)) {
    return (
      <ResourceNotFound
        resourceLabel="Prompt router"
        id={routerArn}
        backHref={inferencePaths.routers()}
        backText="Go to Prompt Routers"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="prompt router"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending || !router) return <LoadingState text="Loading prompt router" />;
    return <RouterContent router={router} />;
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={isConfigured && <Button onClick={() => setIsDeleting(true)}>Delete</Button>}
        >
          {router?.name ?? routerArn}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && router && (
        <DeletePromptRoutersModal
          routers={[router]}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(inferencePaths.routers('configured'))}
        />
      )}
    </ContentLayout>
  );
}
