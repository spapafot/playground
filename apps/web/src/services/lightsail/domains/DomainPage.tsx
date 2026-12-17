import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Tabs from '@cloudscape-design/components/tabs';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { DeleteResourceTab } from '../components/DeleteResourceTab';
import { ResourceTagsTab } from '../components/ResourceTagsTab';
import { lightsailPaths, TAB_SEARCH_PARAM } from '../lightsail-paths';
import { lightsailQueryKeys } from '../lightsail-queries';
import { DnsRecordsTab } from './DnsRecordsTab';
import { formatRecordCount, userRecords } from './domains-format';
import { useDeleteDomain, useDomain } from './domains-queries';
import type { DomainSummary } from './domains-types';
import { LightsailNotFound } from '../components/LightsailNotFound';

const TAB_IDS = ['records', 'tags', 'delete'] as const;
type DomainTabId = (typeof TAB_IDS)[number];

function readTab(searchParams: URLSearchParams): DomainTabId {
  const tab = searchParams.get(TAB_SEARCH_PARAM);
  return TAB_IDS.find((id) => id === tab) ?? 'records';
}

/** The DNS zone page (built without a capture): DNS records, Tags and Delete tabs in ?tab=. */
export function DomainPage() {
  const { name = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const deleteDomain = useDeleteDomain();
  // Paused once the delete starts, so the invalidation does not refetch the deleted zone
  const domain = useDomain(name, deleteDomain.isIdle || deleteDomain.isError);
  const { notify } = useNotifications();
  const reportError = useReportError();

  if (isNotFound(domain.error)) {
    return (
      <LightsailNotFound
        title="DNS zone not found"
        message={`The DNS zone ${name} does not exist. It may have been deleted.`}
        backHref={lightsailPaths.domains}
        backText="Go to Domains & DNS"
      />
    );
  }

  function confirmDelete(): void {
    deleteDomain.mutate(name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the DNS zone ${name}.` });
        navigate(lightsailPaths.domains);
      },
      onError: (error) => reportError(error, `Failed to delete ${name}`),
    });
  }

  function renderContent(data: DomainSummary) {
    return (
      <Tabs
        activeTabId={readTab(searchParams)}
        onChange={({ detail }) =>
          navigate(lightsailPaths.domain(name, detail.activeTabId), { replace: true })
        }
        tabs={[
          { id: 'records', label: 'DNS records', content: <DnsRecordsTab domain={data} /> },
          {
            id: 'tags',
            label: 'Tags',
            content: (
              <ResourceTagsTab
                resourceName={data.name}
                tags={data.tags}
                invalidates={[lightsailQueryKeys.domains]}
              />
            ),
          },
          {
            id: 'delete',
            label: 'Delete',
            content: (
              <DeleteResourceTab
                resourceType="DNS zone"
                resourceName={data.name}
                description="Deleting the DNS zone removes it and all of its records. Names in the domain stop resolving through Lightsail."
                isDeleting={deleteDomain.isPending}
                onDelete={confirmDelete}
              />
            ),
          },
        ]}
      />
    );
  }

  const data = domain.data;
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={
            data ? `DNS zone · ${formatRecordCount(userRecords(data).length)}` : undefined
          }
        >
          {name}
        </Header>
      }
    >
      {domain.error ? (
        <ResourceErrorAlert
          error={domain.error}
          resourceLabel="the DNS zone"
          onRetry={() => void domain.refetch()}
        />
      ) : data ? (
        renderContent(data)
      ) : (
        <LoadingState text="Loading DNS zone" />
      )}
    </ContentLayout>
  );
}
