import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { InfoLink } from '../../components/InfoLink';
import { TagsEditor } from '../../components/TagsEditor';
import type { TagDraft } from '../../utils/tags';
import { tagLimitText } from './tag-limit';

interface TagsContainerProps {
  tags: TagDraft[];
  keyErrors: ReadonlyArray<string | null>;
  onChange: (tags: TagDraft[]) => void;
}

/** The "Tags" container of the request and import pages. */
export function TagsContainer({ tags, keyErrors, onChange }: TagsContainerProps) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Tags" />}>
          Tags
        </Header>
      }
    >
      <TagsEditor
        tags={tags}
        keyErrors={keyErrors}
        additionalInfo={tagLimitText}
        onChange={onChange}
      />
    </Container>
  );
}
