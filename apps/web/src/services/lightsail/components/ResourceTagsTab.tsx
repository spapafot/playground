import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import type { QueryKey } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { type TagDraft, validateTags } from '../../../utils/tags';
import { useReplaceTags } from '../lightsail-queries';
import type { LightsailTag } from '../lightsail-types';
import { removedTagKeys, toTagDrafts, toTagInputs } from './lightsail-tags';

interface ResourceTagsTabProps {
  resourceName: string;
  tags: readonly LightsailTag[];
  /** The queries that show the resource's tags, refreshed after a save. */
  invalidates: readonly QueryKey[];
}

/**
 * A resource page's "Tags" tab (built without a capture): the tag rows and "Save changes",
 * which writes new and changed tags and removes deleted keys.
 */
export function ResourceTagsTab({ resourceName, tags, invalidates }: ResourceTagsTabProps) {
  const [drafts, setDrafts] = useState<TagDraft[]>(() => toTagDrafts(tags));
  const [isSubmitted, setSubmitted] = useState(false);
  const replaceTags = useReplaceTags(invalidates);
  const { notify } = useNotifications();
  const reportError = useReportError();

  // A refetch after the save (or another tab's change) shows the stored tags again
  useEffect(() => {
    setDrafts(toTagDrafts(tags));
  }, [tags]);

  const keyErrors = isSubmitted ? validateTags(drafts) : [];

  function save(): void {
    setSubmitted(true);
    if (validateTags(drafts).some(Boolean)) return;
    replaceTags.mutate(
      {
        resourceName,
        tags: toTagInputs(drafts),
        removedKeys: removedTagKeys(tags, drafts),
      },
      {
        onSuccess: () => {
          setSubmitted(false);
          notify({ type: 'success', content: `Saved the tags of ${resourceName}.` });
        },
        onError: (error) => reportError(error, `Failed to save the tags of ${resourceName}`),
      },
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Key-value tags are used to filter and organize your resources, organize your billing, and control access to your resources."
          actions={
            <Button variant="primary" onClick={save} loading={replaceTags.isPending}>
              Save changes
            </Button>
          }
        >
          Tags
        </Header>
      }
    >
      <TagsEditor
        tags={drafts}
        onChange={setDrafts}
        keyErrors={Object.fromEntries(keyErrors.map((error, index) => [index, error]))}
        additionalInfo={() => 'You can add up to 50 tags.'}
      />
    </Container>
  );
}
