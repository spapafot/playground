import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { hasOnlyName, nameOf, withName } from './launch-draft';
import type { LaunchSectionProps } from './launch-fields';
import { LaunchTagsEditor } from './LaunchTagsEditor';

/** "Name and tags" of the launch form; "Add additional tags" opens the tag rows. */
export function NameAndTagsSection({ draft, onChange, errors }: LaunchSectionProps) {
  const [showTags, setShowTags] = useState(false);
  // Also when a template loads later; the rows then stay open while tags are removed
  if (!showTags && !hasOnlyName(draft.tags)) setShowTags(true);

  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Name and tags" />}>
          Name and tags
        </Header>
      }
    >
      {showTags ? (
        <LaunchTagsEditor
          tags={draft.tags}
          keyErrors={errors.tags}
          empty="No tags associated with the resource."
          onChange={(tags) => onChange({ tags })}
        />
      ) : (
        <FormField
          label="Name"
          controlId="launch-name"
          stretch
          secondaryControl={<Link onFollow={() => setShowTags(true)}>Add additional tags</Link>}
        >
          <Input
            controlId="launch-name"
            value={nameOf(draft.tags)}
            placeholder="e.g. My Web Server"
            onChange={({ detail }) => onChange({ tags: withName(draft.tags, detail.value) })}
          />
        </FormField>
      )}
    </Container>
  );
}

/** The template forms' "Resource tags": the tag rows only. */
export function ResourceTagsSection({ draft, onChange, errors }: LaunchSectionProps) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Resource tags" />}>
          Resource tags
        </Header>
      }
    >
      <LaunchTagsEditor
        tags={draft.tags}
        keyErrors={errors.tags}
        empty="No resource tags are currently included in this template. Add a resource tag to include it in the launch template."
        onChange={(tags) => onChange({ tags })}
      />
    </Container>
  );
}
