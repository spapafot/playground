import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Tabs from '@cloudscape-design/components/tabs';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import {
  DEFAULT_REPOSITORY_TAB,
  ecrPaths,
  REPOSITORY_TAB_SEARCH_PARAM,
  type RepositoryTabId,
} from '../ecr-paths';
import { useRepository } from '../ecr-queries';
import { LifecyclePolicyTab } from '../lifecycle/LifecyclePolicyTab';
import { ImagesTab } from './ImagesTab';
import { PermissionsTab } from './PermissionsTab';
import { RepositoryNotFound } from './RepositoryNotFound';
import { RepositoryTagsTab } from './RepositoryTagsTab';
import { SummaryTab } from './SummaryTab';

const TAB_IDS: readonly RepositoryTabId[] = [
  'summary',
  'images',
  'lifecycle',
  'permissions',
  'tags',
];

function readTab(searchParams: URLSearchParams): RepositoryTabId {
  const tab = searchParams.get(REPOSITORY_TAB_SEARCH_PARAM);
  return TAB_IDS.find((id) => id === tab) ?? DEFAULT_REPOSITORY_TAB;
}

/** The repository page, with the console's tabs. */
export function RepositoryPage() {
  const { name = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { data: repository, error, isPending, refetch } = useRepository(name);
  const activeTab = readTab(searchParams);

  if (isNotFound(error)) return <RepositoryNotFound name={name} />;

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="repository"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending || !repository) return <LoadingState text="Loading repository" />;
    return (
      <Tabs
        activeTabId={activeTab}
        onChange={({ detail }) =>
          navigate(ecrPaths.repository(name, detail.activeTabId as RepositoryTabId), {
            replace: true,
          })
        }
        tabs={[
          {
            id: 'summary',
            label: 'Summary',
            content: <SummaryTab repository={repository} onRefresh={() => void refetch()} />,
          },
          { id: 'images', label: 'Images', content: <ImagesTab repository={repository} /> },
          {
            id: 'lifecycle',
            label: 'Lifecycle policy',
            content: <LifecyclePolicyTab repositoryName={repository.name} />,
          },
          {
            id: 'permissions',
            label: 'Permissions',
            content: <PermissionsTab repositoryName={repository.name} />,
          },
          {
            id: 'tags',
            label: 'Repository tags',
            content: <RepositoryTagsTab repositoryName={repository.name} />,
          },
        ]}
      />
    );
  }

  return (
    <ContentLayout header={<Header variant="h1">{name}</Header>}>{renderContent()}</ContentLayout>
  );
}
