import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import type { TagDraft } from '../../../utils/tags';

/** The create-instance form's wording; the older forms (database, disk) pass their own. */
export const INSTANCE_TAGS_DESCRIPTION =
  "You can't rename your Lightsail resources. But you can add tags, and you can rename tags as many times as you need. Key-value tags are used to filter and organize your resources, organize your billing, and control access to your resources in the Lightsail console.";
export const OLDER_FORM_TAGS_DESCRIPTION =
  'Use tags to filter and organize your resources in the Lightsail console. Key-value tags can also be used to organize your billing, and to control access to your resources.';

interface LightsailTagsFieldProps {
  tags: TagDraft[];
  onChange: (tags: TagDraft[]) => void;
  /** validateTags output from src/utils/tags. */
  keyErrors?: Readonly<Record<number, string | null | undefined>>;
  title?: string;
  description?: string;
}

/**
 * The tagging section of the create forms. The console's older forms split "Key-only tags" and
 * "Key-value tags"; one editor covers both here (a key with an empty value is key-only).
 */
export function LightsailTagsField({
  tags,
  onChange,
  keyErrors,
  title = 'Tagging options - optional',
  description = INSTANCE_TAGS_DESCRIPTION,
}: LightsailTagsFieldProps) {
  return (
    <Container
      header={
        <Header variant="h2" description={description} info={<InfoLink topic={title} />}>
          {title}
        </Header>
      }
    >
      <TagsEditor
        tags={tags}
        onChange={onChange}
        keyErrors={keyErrors}
        additionalInfo={() => 'You can add up to 50 tags.'}
      />
    </Container>
  );
}
