import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { secretsManagerPaths } from '../../secretsmanager/secretsmanager-paths';
import { formatEcrDateTime } from '../ecr-format';
import { ecrPaths } from '../ecr-paths';
import { isRootPrefix } from '../registry/registry-prefix';
import { formatCachePrefix, secretNameOf, upstreamRegistryName } from './cache-rule-model';
import {
  useCacheRules,
  useDeleteCacheRule,
  useValidateCacheRule,
  type CacheRule,
} from './cache-rules-queries';
import { EditCredentialsModal } from './EditCredentialsModal';

// The rule is held here, not read from the selection: the refreshed table drops a deleted row
type OpenModal = { kind: 'credentials' | 'delete'; rule: CacheRule };

const COLUMNS: TableProps.ColumnDefinition<CacheRule>[] = [
  {
    id: 'cachePrefix',
    header: 'Cache namespace',
    cell: ({ cachePrefix }) => formatCachePrefix(cachePrefix),
    sortingField: 'cachePrefix',
    isRowHeader: true,
  },
  {
    id: 'upstream',
    header: 'Upstream registry',
    cell: ({ upstreamUrl }) => `${upstreamRegistryName(upstreamUrl)} (${upstreamUrl})`,
    sortingField: 'upstreamUrl',
  },
  {
    id: 'upstreamPrefix',
    header: 'Upstream namespace',
    cell: ({ upstreamPrefix }) => (isRootPrefix(upstreamPrefix) ? 'All' : upstreamPrefix),
  },
  {
    id: 'secret',
    header: 'AWS secret',
    cell: ({ credentialArn }) =>
      credentialArn ? (
        <RouterLink href={secretsManagerPaths.secret(secretNameOf(credentialArn))}>
          {secretNameOf(credentialArn)}
        </RouterLink>
      ) : (
        EMPTY_VALUE
      ),
  },
  {
    id: 'createdAt',
    header: 'Created at',
    cell: ({ createdAt }) => formatEcrDateTime(createdAt),
    sortingField: 'createdAt',
  },
];

/** The registry's pull through cache rules, built without a capture. */
export function CacheRulesPage() {
  const followLink = useFollowLink();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const cacheRules = useCacheRules();
  const validateRule = useValidateCacheRule();
  const deleteRule = useDeleteCacheRule();
  const [openModal, setOpenModal] = useState<OpenModal | null>(null);
  const closeModal = () => setOpenModal(null);
  const addButton = (variant: 'normal' | 'primary') => (
    <Button variant={variant} href={ecrPaths.createCacheRule} onFollow={followLink}>
      Add rule
    </Button>
  );

  function validate({ cachePrefix, upstreamUrl }: CacheRule): void {
    validateRule.mutate(cachePrefix, {
      onSuccess: ({ isValid, failureReason }) =>
        notify(
          isValid
            ? {
                type: 'success',
                content: `Cache rule ${cachePrefix} is valid: ECR can reach ${upstreamUrl}.`,
              }
            : {
                type: 'error',
                header: `Cache rule ${cachePrefix} is not valid`,
                content: failureReason ?? `ECR cannot reach ${upstreamUrl}.`,
              },
        ),
      onError: (error) => reportError(error, 'Failed to validate cache rule'),
    });
  }

  return (
    <SpaceBetween size="l">
      <Alert type="info">
        A pull through a rule creates its repository, but the emulator stores a placeholder image
        without the upstream layers. Docker refuses to run it.
      </Alert>
      <ResourceTable<CacheRule>
        title="Pull through cache rules"
        description="A rule caches the images of an upstream registry in your private registry when they are pulled."
        query={cacheRules}
        columnDefinitions={COLUMNS}
        getKey={({ cachePrefix }) => cachePrefix}
        getName={({ cachePrefix }) => cachePrefix}
        getSearchTexts={({ cachePrefix, upstreamUrl, upstreamPrefix }) => [
          cachePrefix,
          upstreamUrl,
          upstreamRegistryName(upstreamUrl),
          upstreamPrefix,
        ]}
        emptyTitle="No pull through cache rules"
        emptyDescription="Add a rule to pull images from an upstream registry through this one."
        emptyAction={addButton('normal')}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              loading={validateRule.isPending}
              onClick={() => selected && validate(selected)}
            >
              Validate
            </Button>
            <Button
              // Only a rule for a registry that asks for credentials has any to change
              disabled={!selected?.credentialArn}
              onClick={() => selected && setOpenModal({ kind: 'credentials', rule: selected })}
            >
              Edit credentials
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'delete', rule: selected })}
            >
              Delete
            </Button>
            {addButton('primary')}
          </SpaceBetween>
        )}
      />
      {openModal?.kind === 'credentials' && (
        <EditCredentialsModal rule={openModal.rule} onDismiss={closeModal} />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteResourceModal
          resourceType="cache rule"
          name={openModal.rule.cachePrefix}
          deletion={deleteRule}
          variables={openModal.rule.cachePrefix}
          onDismiss={closeModal}
        >
          The repositories it created stay.
        </DeleteResourceModal>
      )}
    </SpaceBetween>
  );
}
