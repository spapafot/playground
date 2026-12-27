import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { QueryKey } from '@tanstack/react-query';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { ReservedTags } from '../../../components/ReservedTags';
import { TagsEditor } from '../../../components/TagsEditor';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  editableTags,
  fromTagMap,
  hasTagChanges,
  toTagMap,
  validateTags,
} from '../../../utils/tags';
import { useReplaceTags } from '../lightsail-queries';
import type { LightsailTag } from '../lightsail-types';
import { toLightsailTagMap, toTagInputs } from './lightsail-tags';
import { useStoredForm } from './use-stored-form';

interface ResourceTagsTabProps {
  resourceName: string;
  tags: readonly LightsailTag[];
  /** The queries that show the resource's tags, refreshed after a save. */
  invalidates: readonly QueryKey[];
}

/**
 * A resource page's "Tags" tab (built without a capture): the tag rows and "Save changes",
 * which saves only what the user changed.
 */
export function ResourceTagsTab({ resourceName, tags, invalidates }: ResourceTagsTabProps) {
  const storedTags = toLightsailTagMap(tags);
  const form = useStoredForm({ rows: fromTagMap(editableTags(storedTags)) });
  const { rows } = form.values;
  const [isSubmitted, setSubmitted] = useState(false);
  const replaceTags = useReplaceTags(invalidates);
  const flash = useFormFlash('lightsail-resource-tags');

  const keyErrors = isSubmitted ? validateTags(rows) : [];

  function save(): void {
    setSubmitted(true);
    if (validateTags(rows).some(Boolean)) return;
    // A row that was only moved or typed again is no change
    if (!hasTagChanges(toTagMap(form.opened.rows), toTagMap(rows))) {
      setSubmitted(false);
      return;
    }
    replaceTags.mutate(
      {
        resourceName,
        tags: toTagInputs(rows),
        loaded: toTagInputs(form.opened.rows),
      },
      {
        onSuccess: () => {
          setSubmitted(false);
          form.markSaved({ rows });
          flash.reportSuccess(`Saved the tags of ${resourceName}.`);
        },
        onError: (error) =>
          flash.reportFailure(error, `Failed to save the tags of ${resourceName}`),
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
            <DoubleClickGuard>
              <Button
                variant="primary"
                disabled={!form.isChanged}
                onClick={save}
                loading={replaceTags.isPending}
              >
                Save changes
              </Button>
            </DoubleClickGuard>
          }
        >
          Tags
        </Header>
      }
    >
      <SpaceBetween size="l">
        <ReservedTags tags={storedTags} />
        <TagsEditor
          tags={rows}
          onChange={(next) => form.change({ rows: next })}
          keyErrors={Object.fromEntries(keyErrors.map((error, index) => [index, error]))}
          additionalInfo={() => 'You can add up to 50 tags.'}
        />
      </SpaceBetween>
    </Container>
  );
}
