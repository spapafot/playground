import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatEcrDateTime, formatEncryptionType, formatTagMutability } from '../ecr-format';
import { ecrPaths } from '../ecr-paths';
import {
  useCreationTemplates,
  useDeleteCreationTemplate,
  type CreationTemplate,
} from './creation-templates-queries';
import { formatTemplatePrefix, formatTemplateUses } from './template-form-model';

const COLUMNS: TableProps.ColumnDefinition<CreationTemplate>[] = [
  {
    id: 'prefix',
    header: 'Prefix',
    cell: ({ prefix }) => (
      <RouterLink href={ecrPaths.editCreationTemplate(prefix)}>
        {formatTemplatePrefix(prefix)}
      </RouterLink>
    ),
    sortingField: 'prefix',
    isRowHeader: true,
  },
  {
    id: 'appliedFor',
    header: 'Applied for',
    cell: ({ appliedFor }) => formatTemplateUses(appliedFor) || EMPTY_VALUE,
  },
  {
    id: 'tagMutability',
    header: 'Tag mutability',
    cell: ({ tagMutability, exclusionFilters }) =>
      formatTagMutability({ tagMutability, tagMutabilityExclusions: exclusionFilters }),
  },
  {
    id: 'encryption',
    header: 'Encryption type',
    cell: ({ encryptionType }) => formatEncryptionType(encryptionType),
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => description || EMPTY_VALUE,
  },
  {
    id: 'updatedAt',
    header: 'Updated at',
    cell: ({ updatedAt }) => formatEcrDateTime(updatedAt),
    sortingField: 'updatedAt',
  },
];

/** The registry's repository creation templates, built without a capture. */
export function CreationTemplatesPage() {
  const followLink = useFollowLink();
  const templates = useCreationTemplates();
  const deleteTemplate = useDeleteCreationTemplate();
  // Held here, not read from the selection: the refreshed table drops the deleted row
  const [deletedPrefix, setDeletedPrefix] = useState<string | null>(null);
  const createButton = (variant: 'normal' | 'primary') => (
    <Button variant={variant} href={ecrPaths.createCreationTemplate} onFollow={followLink}>
      Create template
    </Button>
  );

  return (
    <SpaceBetween size="l">
      <Alert type="info">
        Templates apply only to repositories that ECR creates itself. A repository that you create,
        or that you import an image into, does not use them.
      </Alert>
      <ResourceTable<CreationTemplate>
        title="Repository creation templates"
        description="A template sets up the repositories that ECR creates for you. The template with the longest matching prefix applies."
        query={templates}
        columnDefinitions={COLUMNS}
        getKey={({ prefix }) => prefix}
        getName={({ prefix }) => prefix}
        getSearchTexts={({ prefix, description, appliedFor }) => [
          prefix,
          description,
          formatTemplateUses(appliedFor),
        ]}
        emptyTitle="No repository creation templates"
        emptyDescription="Repositories that ECR creates get the default settings."
        emptyAction={createButton('normal')}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              href={selected && ecrPaths.editCreationTemplate(selected.prefix)}
              onFollow={followLink}
            >
              Edit
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setDeletedPrefix(selected.prefix)}
            >
              Delete
            </Button>
            {createButton('primary')}
          </SpaceBetween>
        )}
      />
      {deletedPrefix !== null && (
        <DeleteResourceModal
          resourceType="creation template"
          name={deletedPrefix}
          deletion={deleteTemplate}
          variables={deletedPrefix}
          onDismiss={() => setDeletedPrefix(null)}
        >
          The repositories it was used for keep their settings.
        </DeleteResourceModal>
      )}
    </SpaceBetween>
  );
}
