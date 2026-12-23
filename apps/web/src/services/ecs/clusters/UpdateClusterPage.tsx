import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound, type ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { fromTagMap, toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import { ecsPaths } from '../ecs-paths';
import {
  fromClusterDetail,
  toClusterSettingsInput,
  validateDefaultNamespace,
  validateExecuteCommandLogging,
  type ClusterSettingsValues,
} from './cluster-form-model';
import { useCluster, useSetClusterTags, useUpdateCluster } from './clusters-queries';
import type { ClusterDetail, TagMap } from './clusters-types';
import {
  EncryptionSection,
  MonitoringSection,
  ServiceConnectDefaultsSection,
} from './ClusterSettingsSections';
import { TagsSection } from './TagsSection';

const SYSTEM_TAG_PREFIX = 'aws:';

function userTagDrafts(tags: TagMap): TagDraft[] {
  return fromTagMap(tags).filter((tag) => !tag.key.startsWith(SYSTEM_TAG_PREFIX));
}

function sameTags(first: TagMap, second: TagMap): boolean {
  const firstKeys = Object.keys(first);
  return (
    firstKeys.length === Object.keys(second).length &&
    firstKeys.every((key) => second[key] === first[key])
  );
}

function UpdateClusterForm({ cluster }: { cluster: ClusterDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateCluster = useUpdateCluster(cluster.clusterName);
  const setTags = useSetClusterTags(cluster.clusterName);
  const [settings, setSettings] = useState<ClusterSettingsValues>(() => fromClusterDetail(cluster));
  const [tags, setTagDrafts] = useState<TagDraft[]>(() => userTagDrafts(cluster.tags));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const loggingError = hasSubmitted ? validateExecuteCommandLogging(settings) : null;
  const namespaceError = hasSubmitted ? validateDefaultNamespace(settings) : null;
  const tagErrors = hasSubmitted ? validateTags(tags) : [];
  const clusterPage = ecsPaths.cluster(cluster.clusterName);

  async function save(): Promise<void> {
    await updateCluster.mutateAsync(toClusterSettingsInput(settings));
    const newTags = toTagMap(tags);
    if (!sameTags(newTags, toTagMap(userTagDrafts(cluster.tags)))) {
      await setTags.mutateAsync(newTags);
    }
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (
      validateExecuteCommandLogging(settings) !== null ||
      validateDefaultNamespace(settings) !== null ||
      validateTags(tags).some((message) => message !== null)
    ) {
      return;
    }
    save().then(
      () => {
        notify({ type: 'success', content: `Cluster ${cluster.clusterName} has been updated.` });
        navigate(clusterPage);
      },
      (error: ApiError) => reportError(error, 'Failed to update cluster'),
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic="Update cluster" />}>
            Update cluster
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Update"
            isSubmitting={updateCluster.isPending || setTags.isPending}
            onCancel={() => navigate(clusterPage)}
          />
        }
      >
        <SpaceBetween size="l">
          <ServiceConnectDefaultsSection
            defaultExpanded
            values={settings}
            namespaceError={namespaceError}
            onChange={(changes) => setSettings((current) => ({ ...current, ...changes }))}
          />
          <MonitoringSection
            defaultExpanded
            values={settings}
            loggingError={loggingError}
            onChange={(changes) => setSettings((current) => ({ ...current, ...changes }))}
          />
          <EncryptionSection
            defaultExpanded
            values={settings}
            onChange={(changes) => setSettings((current) => ({ ...current, ...changes }))}
          />
          <TagsSection
            description="Tags help you to identify and organize your clusters."
            tags={tags}
            keyErrors={tagErrors}
            onChange={setTagDrafts}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Update cluster, built without a capture: Create without the name and the infrastructure. */
export function UpdateClusterPage() {
  const { cluster: clusterName = '' } = useParams();
  const { data: cluster, error, isPending, refetch } = useCluster(clusterName);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Cluster not found"
        message={`The cluster ${clusterName} does not exist in this Region.`}
        backHref={ecsPaths.clusters}
        backText="View clusters"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="cluster" onRetry={() => void refetch()} />
    );
  }
  if (isPending || !cluster) return <LoadingState text="Loading cluster" />;
  return <UpdateClusterForm cluster={cluster} />;
}
