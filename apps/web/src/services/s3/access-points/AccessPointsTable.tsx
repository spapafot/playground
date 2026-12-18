import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { useCopyText } from '../../../components/use-copy-text';
import { EMPTY_VALUE } from '../../../config';
import { s3Paths } from '../s3-paths';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import { accessPointPathsFor } from './access-points-paths';
import { useAccessPoints } from './access-points-queries';
import type { AccessPointBucketType, AccessPointSummary } from './access-points-types';
import { DeleteAccessPointModal } from './DeleteAccessPointModal';

interface AccessPointsTableProps {
  /** Shows the access points of this bucket only, for the bucket page's tab. */
  bucketName?: string;
  bucketType?: AccessPointBucketType;
}

const TABLE_TEXT = {
  'general-purpose': {
    title: 'Access Points',
    description:
      'Amazon S3 Access Points simplify managing data access at scale for shared datasets in S3. Access points are named network endpoints that are attached to buckets.',
  },
  directory: {
    title: 'Access points for directory buckets',
    description:
      'Access points for directory buckets are named network endpoints that you can use to manage access to shared datasets in directory buckets.',
  },
} as const;

/** Room for a typical access point or bucket name on one line. */
const NAME_MIN_WIDTH = 180;

type OpenModal = { kind: 'delete'; name: string } | null;

export function AccessPointsTable({
  bucketName,
  bucketType = 'general-purpose',
}: AccessPointsTableProps) {
  const navigate = useNavigate();
  const copyText = useCopyText();
  const query = useAccessPoints(bucketType, bucketName);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const paths = accessPointPathsFor(bucketType);
  const text = TABLE_TEXT[bucketType];
  const createPath = bucketName ? paths.createForBucket(bucketName) : paths.create;

  function renderActions(selected: AccessPointSummary | undefined) {
    return (
      <SpaceBetween direction="horizontal" size="xs">
        <Button
          iconName="copy"
          formAction="none"
          disabled={!selected?.alias}
          onClick={() => void copyText('Access Point alias', selected?.alias ?? '')}
        >
          Copy Access Point alias
        </Button>
        <Button
          iconName="copy"
          formAction="none"
          disabled={!selected}
          onClick={() => void copyText('Access Point ARN', selected?.arn ?? '')}
        >
          Copy ARN
        </Button>
        <ButtonDropdown
          disabled={!selected}
          items={[
            { id: 'edit-policy', text: 'Edit access point policy' },
            { id: 'delete', text: 'Delete' },
          ]}
          onItemClick={({ detail }) => {
            if (!selected) return;
            if (detail.id === 'delete') setOpenModal({ kind: 'delete', name: selected.name });
            else navigate(paths.editPolicy(selected.name));
          }}
        >
          Actions
        </ButtonDropdown>
        <Button variant="primary" formAction="none" onClick={() => navigate(createPath)}>
          Create access point
        </Button>
      </SpaceBetween>
    );
  }

  return (
    <>
      <S3ResourceTable
        title={text.title}
        resourceLabel="access points"
        infoTopic={text.title}
        description={text.description}
        query={query}
        itemKey={(accessPoint) => accessPoint.name}
        filterPlaceholder="Find Access Points by name"
        emptyDescription={
          bucketName
            ? "This bucket doesn't have any access points."
            : "You don't have any access points in this Region."
        }
        emptyAction={
          <Button formAction="none" onClick={() => navigate(createPath)}>
            Create access point
          </Button>
        }
        defaultSortingField="name"
        renderActions={renderActions}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: ({ name }) => <RouterLink href={paths.detail(name)}>{name}</RouterLink>,
            sortingField: 'name',
            // The long alias would otherwise take the room and wrap the names
            minWidth: NAME_MIN_WIDTH,
            isRowHeader: true,
          },
          {
            id: 'networkOrigin',
            header: 'Network origin',
            cell: ({ networkOrigin }) =>
              networkOrigin === 'VPC' ? 'Virtual private cloud (VPC)' : 'Internet',
            sortingField: 'networkOrigin',
          },
          ...(bucketName
            ? []
            : [
                {
                  id: 'bucket',
                  header: 'Data source name',
                  cell: ({ bucket }: AccessPointSummary) => (
                    <RouterLink href={s3Paths.bucket(bucket)}>{bucket}</RouterLink>
                  ),
                  sortingField: 'bucket',
                  minWidth: NAME_MIN_WIDTH,
                },
              ]),
          {
            id: 'bucketAccountId',
            header: 'Data source owner account ID',
            cell: ({ bucketAccountId }) => bucketAccountId ?? EMPTY_VALUE,
            sortingField: 'bucketAccountId',
          },
          {
            id: 'alias',
            header: 'Access Point alias',
            cell: ({ alias }) => alias ?? EMPTY_VALUE,
          },
        ]}
      />
      {openModal && (
        <DeleteAccessPointModal name={openModal.name} onDismiss={() => setOpenModal(null)} />
      )}
    </>
  );
}
