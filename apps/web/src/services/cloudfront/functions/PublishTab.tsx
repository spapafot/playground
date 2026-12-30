import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { isChangedSinceOpened } from '../../../api/client';
import { dialogFailure } from '../../../components/dialog-failure';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { FormModal } from '../../../components/FormModal';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { formatDateTime } from '../../../utils/format';
import { EVENT_LABELS } from '../behaviors/function-choice';
import { behaviorLabel, orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { FunctionAssociation, FunctionDetail, StageDetail } from '../cloudfront-types';
import { AddAssociationModal } from './AddAssociationModal';
import { useFunction, usePublishFunction, useRemoveAssociation } from './function-queries';
import { StoredCodeAlert } from './StoredCodeAlert';
import type { CodeDraft } from './use-code-draft';

const COLUMNS: TableProps.ColumnDefinition<FunctionAssociation>[] = [
  {
    id: 'distribution',
    header: 'Distribution ID',
    cell: ({ distributionId }) => distributionId,
    sortingField: 'distributionId',
    isRowHeader: true,
    minWidth: 190,
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => orEmpty(description),
    sortingField: 'description',
    minWidth: 160,
  },
  {
    id: 'behavior',
    header: 'Cache behavior',
    cell: ({ pathPattern }) => behaviorLabel(pathPattern),
    sortingField: 'pathPattern',
    minWidth: 160,
  },
  {
    id: 'event',
    header: 'Event type',
    cell: ({ event }) => EVENT_LABELS[event],
    sortingField: 'event',
    minWidth: 150,
  },
];

function RemoveAssociationModal({
  functionName,
  association,
  onDismiss,
}: {
  functionName: string;
  association: FunctionAssociation;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const remove = useRemoveAssociation(functionName);
  const { distributionId, pathPattern, event } = association;
  const place = `${distributionId}, ${behaviorLabel(pathPattern)}`;
  return (
    <FormModal
      header="Remove association"
      saveLabel="Remove association"
      saving={remove.isPending}
      error={dialogFailure(remove.error, 'Failed to remove association')}
      onSave={() =>
        remove.mutate(
          { distributionId, pathPattern, event },
          {
            onSuccess: () => {
              notify({ type: 'success', content: `The association with ${place} was removed.` });
              onDismiss();
            },
          },
        )
      }
      onDismiss={onDismiss}
    >
      The distribution {distributionId} no longer runs <b>{functionName}</b> at the event{' '}
      {EVENT_LABELS[event].toLowerCase()} of the cache behavior {behaviorLabel(pathPattern)}.
    </FormModal>
  );
}

function isSameStage(development: StageDetail, live: StageDetail): boolean {
  const arnsOf = ({ keyValueStores }: StageDetail) => keyValueStores.map(({ arn }) => arn);
  return (
    development.code === live.code &&
    development.runtime === live.runtime &&
    isSameValue(arnsOf(development), arnsOf(live))
  );
}

interface PublishTabProps {
  edgeFunction: FunctionDetail;
  draft: CodeDraft;
  /** Runs `action` once the user agrees to lose unsaved code. */
  leave: (action: () => void) => void;
}

export function PublishTab({ edgeFunction, draft, leave }: PublishTabProps) {
  const { name, development, live, associations } = edgeFunction;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const query = useFunction(name);
  const publish = usePublishFunction(name);
  const [isAdding, setIsAdding] = useState(false);
  const [toRemove, setToRemove] = useState<FunctionAssociation | null>(null);
  const isNewer = live !== null && !isSameStage(development, live);

  function publishShown(): void {
    publish.mutate(development.eTag, {
      onSuccess: () =>
        notify({ type: 'success', content: `Function ${name} was published to the live stage.` }),
      onError: (error) => {
        if (!isChangedSinceOpened(error)) {
          reportError(error, 'Failed to publish function');
          return;
        }
        notify({
          type: 'warning',
          header: 'The development stage was changed elsewhere',
          content:
            'Nothing was published. This page now shows the new state. Look at it, then publish again.',
        });
      },
    });
  }

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Publish a function" />}>
            Publish
          </Header>
        }
      >
        <SpaceBetween size="m">
          <KeyValuePairs
            items={[
              {
                label: 'Live stage last modified time',
                value: formatDateTime(live?.lastModifiedAt),
              },
            ]}
          />
          <Box>
            Publish this function to copy it from the development stage to the live stage. Then you
            can associate the live function with one or more cache behaviors.
          </Box>
          {draft.isUnsaved && (
            <Alert type="warning">
              The code has changes that aren&apos;t saved. Only the saved code is published.
            </Alert>
          )}
          {draft.newStoredCode !== null && (
            <StoredCodeAlert storedCode={draft.newStoredCode}>
              It isn&apos;t the code that the Build tab showed you.{' '}
              {live?.code === draft.newStoredCode
                ? 'It is live already:'
                : 'Publishing puts this code live:'}
            </StoredCodeAlert>
          )}
          {isNewer && (
            <Alert type="info">
              The development stage differs from the live stage. Distributions run the live stage
              until you publish.
            </Alert>
          )}
          <Box float="right">
            <DoubleClickGuard>
              <Button variant="primary" loading={publish.isPending} onClick={publishShown}>
                Publish function
              </Button>
            </DoubleClickGuard>
          </Box>
        </SpaceBetween>
      </Container>
      <ResourceTable
        variant="container"
        title="Associated distributions"
        query={{ ...query, data: associations }}
        columnDefinitions={COLUMNS}
        getKey={({ distributionId, pathPattern, event }) =>
          JSON.stringify([distributionId, pathPattern, event])
        }
        getName={({ distributionId, pathPattern }) =>
          `${distributionId}, ${behaviorLabel(pathPattern)}`
        }
        getSearchTexts={({ distributionId, description, pathPattern, event }) => [
          distributionId,
          description ?? '',
          behaviorLabel(pathPattern),
          EVENT_LABELS[event],
        ]}
        isSelectable
        hidesRefresh
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() =>
                selected &&
                leave(() =>
                  navigate(cloudFrontPaths.distribution(selected.distributionId, 'behaviors')),
                )
              }
            >
              View distribution
            </Button>
            <Button disabled={!selected} onClick={() => selected && setToRemove(selected)}>
              Remove association
            </Button>
            <Button
              disabled={!live}
              disabledReason="Publish the function first."
              onClick={() => setIsAdding(true)}
            >
              Add association
            </Button>
          </SpaceBetween>
        )}
        emptyTitle="No associated distributions"
        emptyDescription="No cache behavior runs this function."
      />
      {isAdding && <AddAssociationModal functionName={name} onDismiss={() => setIsAdding(false)} />}
      {toRemove && (
        <RemoveAssociationModal
          functionName={name}
          association={toRemove}
          onDismiss={() => setToRemove(null)}
        />
      )}
    </SpaceBetween>
  );
}
