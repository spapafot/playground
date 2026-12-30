import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { resourceHref, resourceNameFromArn } from '../../resource-pages';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import { useDistributionChange } from '../cloudfront-queries';
import type { DistributionDetail, LegacyLogging, LogDelivery } from '../cloudfront-types';
import {
  bucketNameOfDomain,
  bucketOf,
  formatLabelOf,
  LEGACY_TYPE,
  typeLabelOf,
  withPrefix,
} from './log-format';
import { deleteLogDelivery, updateLegacyLogging, useLogDeliveries } from './logging-queries';

interface LogDestination {
  key: string;
  delivery?: LogDelivery;
  /** The other kind: a setting of the distribution, as it was when the row was made. */
  legacy?: LegacyLogging;
  name: string;
  href: string | null;
  type: string;
  fields: string;
  partitioning: string;
  format: string;
}

const LEGACY_KEY = 'legacy';

/** None are named for a destination that got the default ones. */
function fieldCount(count: number): string {
  if (count === 0) return 'Default';
  return count === 1 ? '1 field' : `${count} fields`;
}

function toDestination(delivery: LogDelivery): LogDestination {
  const { bucketName, prefix } = bucketOf(delivery);
  const isBucket = delivery.kind === 'S3';
  return {
    key: delivery.id,
    delivery,
    name: isBucket ? withPrefix(bucketName, prefix) : resourceNameFromArn(delivery.destinationArn),
    href: resourceHref(delivery.destinationArn),
    type: typeLabelOf(delivery.kind),
    fields: fieldCount(delivery.fields.length),
    partitioning: isBucket ? delivery.suffixPath : '',
    format: formatLabelOf(delivery.outputFormat ?? ''),
  };
}

function toLegacyDestination({ legacyLogging }: DistributionDetail): LogDestination[] {
  if (!legacyLogging.isEnabled) return [];
  const bucketName = bucketNameOfDomain(legacyLogging.bucket);
  return [
    {
      key: LEGACY_KEY,
      legacy: legacyLogging,
      name: withPrefix(bucketName, legacyLogging.prefix) || EMPTY_VALUE,
      href: bucketName ? resourceHref(`arn:aws:s3:::${bucketName}`) : null,
      type: LEGACY_TYPE,
      fields: '',
      partitioning: '',
      format: formatLabelOf('w3c'),
    },
  ];
}

/** Where the access logs of the distribution go. */
export function LoggingTab({ distribution }: { distribution: DistributionDetail }) {
  const { id, legacyLogging } = distribution;
  const navigate = useNavigate();
  const deliveries = useLogDeliveries(id);
  const [toDelete, setToDelete] = useState<LogDestination | null>(null);
  const deletion = useDistributionChange(async ({ delivery, legacy }: LogDestination) => {
    if (delivery) await deleteLogDelivery(id, delivery.id);
    if (legacy) {
      const off = { ...legacy, isEnabled: false, bucket: '', prefix: '' };
      await updateLegacyLogging(id, { ...off, loaded: legacy });
    }
  });

  function openForm({ delivery }: LogDestination): void {
    navigate(
      delivery
        ? cloudFrontPaths.editLogDelivery(id, delivery.id)
        : cloudFrontPaths.legacyLogging(id),
    );
  }

  return (
    <>
      <ResourceTable
        variant="container"
        title="Access log destinations"
        info={<InfoLink topic="Access log destinations" />}
        query={{
          ...deliveries,
          data: deliveries.data && [
            ...deliveries.data.map(toDestination),
            ...toLegacyDestination(distribution),
          ],
        }}
        getKey={({ key }) => key}
        getName={({ name }) => name}
        getSearchTexts={({ name, type, format }) => [name, type, format]}
        isSelectable
        columnDefinitions={[
          {
            id: 'destination',
            header: 'Destination',
            cell: ({ name, href }) => (href ? <RouterLink href={href}>{name}</RouterLink> : name),
            isRowHeader: true,
            width: 290,
          },
          { id: 'type', header: 'Type', cell: ({ type }) => type, width: 180 },
          {
            id: 'fields',
            header: 'Selected fields',
            cell: ({ fields }) => orEmpty(fields),
            width: 150,
          },
          {
            id: 'partitioning',
            header: 'Partitioning',
            cell: ({ partitioning }) => orEmpty(partitioning),
            width: 340,
          },
          {
            id: 'format',
            header: 'Output format',
            cell: ({ format }) => orEmpty(format),
            width: 140,
          },
        ]}
        renderActions={(selected) => {
          const isEditable = !selected?.delivery || selected.delivery.kind === 'S3';
          return (
            <SpaceBetween direction="horizontal" size="xs">
              <ButtonDropdown
                disabled={!selected}
                items={[
                  {
                    id: 'edit',
                    text: 'Edit',
                    disabled: !isEditable,
                    disabledReason: 'Only destinations in Amazon S3 can be edited here.',
                  },
                  { id: 'delete', text: 'Delete' },
                ]}
                onItemClick={({ detail }) => {
                  if (!selected) return;
                  if (detail.id === 'edit') openForm(selected);
                  else setToDelete(selected);
                }}
              >
                Manage
              </ButtonDropdown>
              <ButtonDropdown
                items={[
                  { id: 's3', text: 'Amazon S3' },
                  {
                    id: LEGACY_KEY,
                    text: LEGACY_TYPE,
                    disabled: legacyLogging.isEnabled,
                    disabledReason: 'A distribution can have one legacy destination.',
                  },
                ]}
                onItemClick={({ detail }) =>
                  navigate(
                    detail.id === LEGACY_KEY
                      ? cloudFrontPaths.legacyLogging(id)
                      : cloudFrontPaths.createLogDelivery(id),
                  )
                }
              >
                Add
              </ButtonDropdown>
            </SpaceBetween>
          );
        }}
        emptyTitle="There are no access log destinations"
        emptyDescription="Add one to keep a record of every request."
        emptyAction={
          <Button onClick={() => navigate(cloudFrontPaths.createLogDelivery(id))}>
            Create access log delivery
          </Button>
        }
      />
      {toDelete && (
        <DeleteResourceModal
          resourceType="log destination"
          name={toDelete.name}
          deletion={deletion}
          variables={toDelete}
          onDismiss={() => setToDelete(null)}
        >
          Logs that were delivered before stay where they are.
          {toDelete.delivery?.foreignDestinationName && (
            <>
              {' '}
              The delivery destination <b>{toDelete.delivery.foreignDestinationName}</b> in
              CloudWatch Logs, which was not made here, is deleted too unless another delivery uses
              it.
            </>
          )}
        </DeleteResourceModal>
      )}
    </>
  );
}
