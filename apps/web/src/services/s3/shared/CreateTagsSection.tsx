import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { TagsEditor } from '../../../components/TagsEditor';
import type { TagDraft } from '../../../utils/tags';

interface CreateTagsSectionProps {
  /** Plural, for example "access points". */
  resourceLabel: string;
  tags: TagDraft[];
  keyErrors: Array<string | null>;
  onChange: (tags: TagDraft[]) => void;
}

/** The "Tags - optional" container of the S3 create forms. */
export function CreateTagsSection({
  resourceLabel,
  tags,
  keyErrors,
  onChange,
}: CreateTagsSectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={`You can use tags to track costs, organize ${resourceLabel} and control access to them.`}
        >
          Tags - <i>optional</i>
        </Header>
      }
    >
      <TagsEditor tags={tags} keyErrors={keyErrors} onChange={onChange} />
    </Container>
  );
}
