import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { DeleteResourceTab } from '../../components/DeleteResourceTab';
import { ResourceTagsTab } from '../../components/ResourceTagsTab';
import { formatLocation } from '../../lightsail-format';
import { lightsailPaths, TAB_SEARCH_PARAM } from '../../lightsail-paths';
import { lightsailQueryKeys, useBucketBundles, useRegion } from '../../lightsail-queries';
import { formatBucketAccess, formatBucketPlan, formatVersioning } from '../storage-format';
import { BucketStateIndicator } from '../BucketStateIndicator';
import { useBucket, useBucketObjects, useDeleteBucket } from '../storage-queries';
import type { BucketSummary } from '../storage-types';
import { AccessLoggingTab } from './AccessLoggingTab';
import { BucketMetricsTab } from './BucketMetricsTab';
import { ChangePlanModal } from './ChangePlanModal';
import { ObjectsTab } from './ObjectsTab';
import { PermissionsTab } from './PermissionsTab';
import { VersioningTab } from './VersioningTab';
import { LightsailNotFound } from '../../components/LightsailNotFound';

const TAB_IDS = [
  'objects',
  'metrics',
  'permissions',
  'versioning',
  'logging',
  'tags',
  'delete',
] as const;
type BucketTabId = (typeof TAB_IDS)[number];

function readTab(searchParams: URLSearchParams): BucketTabId {
  const tab = searchParams.get(TAB_SEARCH_PARAM);
  return TAB_IDS.find((id) => id === tab) ?? 'objects';
}

function BucketDetails({ bucket }: { bucket: BucketSummary }) {
  const region = useRegion();
  return (
    <Container>
      <KeyValuePairs
        columns={4}
        items={[
          {
            label: 'Bucket URL',
            value: bucket.url ? (
              <CopyableValue label="Bucket URL" value={bucket.url} />
            ) : (
              EMPTY_VALUE
            ),
          },
          {
            label: 'Location',
            value: formatLocation(
              bucket.location,
              region.data?.displayName ?? bucket.location.regionName,
            ),
          },
          { label: 'Access', value: formatBucketAccess(bucket) },
          { label: 'Object versioning', value: formatVersioning(bucket.objectVersioning) },
          { label: 'State', value: <BucketStateIndicator state={bucket.state} /> },
          { label: 'Created', value: formatDateTime(bucket.createdAt) },
          {
            label: 'ARN',
            value: bucket.arn ? <CopyableValue label="ARN" value={bucket.arn} /> : EMPTY_VALUE,
          },
        ]}
      />
    </Container>
  );
}

interface DeleteBucketTabProps {
  bucketName: string;
  /** Versions can hide behind an empty listing, so a bucket that ever versioned counts. */
  mayHoldObjects: boolean;
  isDeleting: boolean;
  onDelete: (forceDelete: boolean) => void;
}

function DeleteBucketTab({
  bucketName,
  mayHoldObjects,
  isDeleting,
  onDelete,
}: DeleteBucketTabProps) {
  const [forceDelete, setForceDelete] = useState(false);
  return (
    <DeleteResourceTab
      resourceType="bucket"
      resourceName={bucketName}
      description="Deleting the bucket removes it and its access keys for good. A bucket that holds objects is deleted only with Force delete, which deletes every object and object version with it."
      confirmationContent={
        mayHoldObjects ? (
          <Checkbox
            checked={forceDelete}
            onChange={({ detail }) => setForceDelete(detail.checked)}
            description="The bucket holds objects or object versions. Delete them with the bucket."
          >
            Force delete
          </Checkbox>
        ) : undefined
      }
      isDeleting={isDeleting}
      onDelete={() => onDelete(mayHoldObjects && forceDelete)}
    />
  );
}

/** The bucket page (built without a capture), with its tabs in ?tab=. */
export function BucketPage() {
  const { name = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const bundles = useBucketBundles();
  const deleteBucket = useDeleteBucket();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [isChangingPlan, setChangingPlan] = useState(false);
  const activeTab = readTab(searchParams);
  // A deleted bucket answers 404: stop reading it and keep the page until it navigates away
  const isBeingDeleted = deleteBucket.isPending || deleteBucket.isSuccess;
  const bucket = useBucket(name, !isBeingDeleted);
  const rootListing = useBucketObjects(name, '', !isBeingDeleted);

  function confirmDelete(forceDelete: boolean): void {
    deleteBucket.mutate(
      { name, forceDelete },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Deleted the bucket ${name}.` });
          navigate(lightsailPaths.storage);
        },
        onError: (error) => reportError(error, `Failed to delete bucket ${name}`),
      },
    );
  }

  if (isNotFound(bucket.error) && !isBeingDeleted) {
    return (
      <LightsailNotFound
        title="Bucket not found"
        message={`The bucket ${name} does not exist in this Region.`}
        backHref={lightsailPaths.storage}
        backText="Go to Storage"
      />
    );
  }

  const data = bucket.data;
  const listing = rootListing.data;
  const mayHoldObjects =
    (listing ? listing.folders.length + listing.objects.length > 0 : false) ||
    (data !== undefined && data.objectVersioning !== 'NeverEnabled');

  function renderContent() {
    if (bucket.error && !isBeingDeleted) {
      return (
        <ResourceErrorAlert
          error={bucket.error}
          resourceLabel="bucket"
          onRetry={() => void bucket.refetch()}
        />
      );
    }
    if (!data) return <LoadingState text="Loading bucket" />;
    return (
      <SpaceBetween size="l">
        <BucketDetails bucket={data} />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            navigate(lightsailPaths.bucket(name, detail.activeTabId), { replace: true })
          }
          tabs={[
            { id: 'objects', label: 'Objects', content: <ObjectsTab bucketName={name} /> },
            { id: 'metrics', label: 'Metrics', content: <BucketMetricsTab bucketName={name} /> },
            { id: 'permissions', label: 'Permissions', content: <PermissionsTab bucket={data} /> },
            { id: 'versioning', label: 'Versioning', content: <VersioningTab bucket={data} /> },
            { id: 'logging', label: 'Access logging', content: <AccessLoggingTab bucket={data} /> },
            {
              id: 'tags',
              label: 'Tags',
              content: (
                <ResourceTagsTab
                  resourceName={name}
                  tags={data.tags}
                  invalidates={[lightsailQueryKeys.buckets]}
                />
              ),
            },
            {
              id: 'delete',
              label: 'Delete',
              content: (
                <DeleteBucketTab
                  bucketName={name}
                  mayHoldObjects={mayHoldObjects}
                  isDeleting={deleteBucket.isPending}
                  onDelete={confirmDelete}
                />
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
          description={
            data
              ? formatBucketPlan(
                  bundles.data?.find((bundle) => bundle.bundleId === data.bundleId),
                  data.bundleId,
                )
              : undefined
          }
          actions={
            data?.ableToUpdateBundle ? (
              <Button onClick={() => setChangingPlan(true)}>Change plan</Button>
            ) : undefined
          }
        >
          {name}
        </Header>
      }
    >
      {renderContent()}
      {isChangingPlan && data && (
        <ChangePlanModal bucket={data} onDismiss={() => setChangingPlan(false)} />
      )}
    </ContentLayout>
  );
}
