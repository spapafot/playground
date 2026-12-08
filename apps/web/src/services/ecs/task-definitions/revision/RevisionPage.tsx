import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { InfoLink } from '../../../../components/InfoLink';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { ecsPaths, readTab, REVISION_TAB_IDS, type RevisionTabId } from '../../ecs-paths';
import { CreateRevisionDropdown, DeployDropdown } from '../action-dropdowns';
import { DeleteRevisionsModal, DeregisterModal } from '../RevisionModals';
import { formatRevisionName } from '../task-definitions-format';
import { useRevision } from '../task-definitions-queries';
import { ContainersTab } from './ContainersTab';
import { JsonTab } from './JsonTab';
import { OverviewContainer } from './OverviewContainer';
import { RevisionTagsTab } from './RevisionTagsTab';
import { StorageTab } from './StorageTab';

type OpenModal = 'deregister' | 'delete' | null;

/** A revision's page (built without a capture): Overview, then Containers, JSON, Storage, Tags. */
export function RevisionPage() {
  const { family = '', revision: revisionParam = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const revision = Number(revisionParam);
  const isValidRevision = Number.isInteger(revision) && revision > 0;
  const detail = useRevision(family, revision, { enabled: isValidRevision });
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const name = formatRevisionName(family, revisionParam);

  if (!isValidRevision || isNotFound(detail.error)) {
    return (
      <NotFoundState
        title="Task definition not found"
        message={`The task definition ${name} does not exist.`}
        backHref={ecsPaths.taskDefinitions}
        backText="View task definitions"
      />
    );
  }

  const taskDefinition = detail.data?.taskDefinition;
  const status = taskDefinition?.status;
  const reference = { family, revision };

  function renderContent() {
    if (detail.error) {
      return (
        <ResourceErrorAlert
          error={detail.error}
          resourceLabel="task definition"
          onRetry={() => void detail.refetch()}
        />
      );
    }
    if (!detail.data || !taskDefinition) return <LoadingState text="Loading task definition" />;
    return (
      <SpaceBetween size="l">
        <OverviewContainer taskDefinition={taskDefinition} />
        <Tabs
          activeTabId={readTab(searchParams, REVISION_TAB_IDS)}
          onChange={({ detail: change }) =>
            navigate(ecsPaths.revision(family, revision, change.activeTabId as RevisionTabId), {
              replace: true,
            })
          }
          tabs={[
            {
              id: 'containers',
              label: 'Containers',
              content: <ContainersTab containers={taskDefinition.containerDefinitions ?? []} />,
            },
            { id: 'json', label: 'JSON', content: <JsonTab taskDefinition={taskDefinition} /> },
            {
              id: 'storage',
              label: 'Storage',
              content: <StorageTab taskDefinition={taskDefinition} />,
            },
            {
              id: 'tags',
              label: 'Tags',
              content: (
                <RevisionTagsTab family={family} revision={revision} tags={detail.data.tags} />
              ),
            },
          ]}
        />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Task definition revision" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <DeployDropdown
                revision={status === 'ACTIVE' ? reference : null}
                disabledReason={
                  status && status !== 'ACTIVE'
                    ? 'Only an active revision can be deployed.'
                    : undefined
                }
              />
              <ButtonDropdown
                disabled={!status || status === 'DELETE_IN_PROGRESS'}
                items={[
                  {
                    id: 'deregister',
                    text: 'Deregister',
                    disabled: status !== 'ACTIVE',
                    disabledReason: 'The revision is already inactive.',
                  },
                  {
                    id: 'delete',
                    text: 'Delete',
                    disabled: status !== 'INACTIVE',
                    disabledReason: 'Deregister the revision before you delete it.',
                  },
                ]}
                onItemClick={({ detail: item }) => setOpenModal(item.id as OpenModal)}
              >
                Actions
              </ButtonDropdown>
              <CreateRevisionDropdown variant="primary" revision={status ? reference : null} />
            </SpaceBetween>
          }
        >
          {name}
        </Header>
      }
    >
      {renderContent()}
      {openModal === 'deregister' && (
        <DeregisterModal revisions={[reference]} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal === 'delete' && (
        <DeleteRevisionsModal
          revisions={[reference]}
          onDismiss={() => setOpenModal(null)}
          onDone={(succeeded) => {
            if (succeeded.length > 0) navigate(ecsPaths.taskDefinitionFamily(family));
          }}
        />
      )}
    </ContentLayout>
  );
}
