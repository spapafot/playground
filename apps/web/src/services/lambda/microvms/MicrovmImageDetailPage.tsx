import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { QueryState } from '../components/QueryState';
import { ResourceTagsTable } from '../components/ResourceTagsTable';
import { lambdaPaths, TAB_SEARCH_PARAM, type MicrovmImageTabId } from '../lambda-paths';
import { ImageVersionsTab } from './ImageVersionsTab';
import {
  useDeleteMicrovmImage,
  useMicrovmImage,
  useMicrovms,
  type MicrovmImageDetail,
} from './microvms-api';
import { MicrovmState } from './MicrovmState';
import { MicrovmsTable } from './MicrovmsTable';

const TAB_IDS: readonly MicrovmImageTabId[] = ['versions', 'microvms', 'tags'];

function ImageMicrovmsTab({ imageName }: { imageName: string }) {
  const query = useMicrovms(imageName);
  return (
    <MicrovmsTable
      microvms={query.data ?? []}
      isLoading={query.isPending}
      imageName={imageName}
      variant="container"
      headerVariant="h2"
    />
  );
}

function ImageDetails({ image }: { image: MicrovmImageDetail }) {
  return (
    <Container header={<Header variant="h2">Image details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'State', value: <MicrovmState state={image.state} /> },
          { label: 'Latest active version', value: image.latestActiveVersion ?? EMPTY_VALUE },
          { label: 'Latest failed version', value: image.latestFailedVersion ?? EMPTY_VALUE },
          { label: 'ARN', value: <CopyableValue label="ARN" value={image.arn} /> },
          { label: 'Created', value: formatDateTime(image.createdAt) },
          { label: 'Last modified', value: formatDateTime(image.updatedAt) },
        ]}
      />
    </Container>
  );
}

function ImageTabs({ image }: { image: MicrovmImageDetail }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get(TAB_SEARCH_PARAM) as MicrovmImageTabId | null;
  const activeTabId = requested && TAB_IDS.includes(requested) ? requested : 'versions';
  return (
    <Tabs
      activeTabId={activeTabId}
      onChange={({ detail }) =>
        setSearchParams({ [TAB_SEARCH_PARAM]: detail.activeTabId }, { replace: true })
      }
      tabs={[
        { id: 'versions', label: 'Versions', content: <ImageVersionsTab image={image} /> },
        { id: 'microvms', label: 'MicroVMs', content: <ImageMicrovmsTab imageName={image.name} /> },
        { id: 'tags', label: 'Tags', content: <ResourceTagsTable resourceArn={image.arn} /> },
      ]}
    />
  );
}

export function MicrovmImageDetailPage() {
  const { image: name = '' } = useParams();
  const navigate = useNavigate();
  const query = useMicrovmImage(name);
  const deleteImage = useDeleteMicrovmImage();
  const [isDeleting, setIsDeleting] = useState(false);
  return (
    <>
      <QueryState
        query={query}
        resourceLabel="MicroVM image"
        notFound={{
          name: name,
          backHref: lambdaPaths.microvmImages,
          backText: 'Go to MicroVM images',
        }}
      >
        {(image) => (
          <SpaceBetween size="l">
            <Header
              variant="h1"
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button onClick={() => setIsDeleting(true)}>Delete</Button>
                  <Button
                    disabled={image.versions.length === 0}
                    onClick={() => navigate(lambdaPaths.updateMicrovmImage(name))}
                  >
                    Update image
                  </Button>
                  <Button
                    variant="primary"
                    disabled={!image.latestActiveVersion}
                    onClick={() => navigate(lambdaPaths.runMicrovm(name))}
                  >
                    Run MicroVM
                  </Button>
                </SpaceBetween>
              }
            >
              {image.name}
            </Header>
            <ImageDetails image={image} />
            <ImageTabs image={image} />
          </SpaceBetween>
        )}
      </QueryState>
      {/* Outside QueryState: the refetch after the delete fails, which would close the dialog
          before its success message */}
      {isDeleting && (
        <DeleteResourceModal
          resourceType="MicroVM image"
          name={name}
          resourceKey={name}
          mutation={deleteImage}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(lambdaPaths.microvmImages)}
        >
          Permanently delete the MicroVM image <b>{name}</b> with all its versions? Its MicroVMs
          must be terminated first. You can&apos;t undo this action.
        </DeleteResourceModal>
      )}
    </>
  );
}
