import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { TagsEditor } from '../../../components/TagsEditor';
import { type TagDraft, validateTags } from '../../../utils/tags';

interface TagsContainerProps {
  tags: TagDraft[];
  onChange: (tags: TagDraft[]) => void;
  /** Errors stay hidden until the first submit. */
  hasSubmitted: boolean;
}

/** The last container of a create form. */
export function TagsContainer({ tags, onChange, hasSubmitted }: TagsContainerProps) {
  return (
    <Container
      header={
        <Header variant="h2">
          Tags - <i>optional</i>
        </Header>
      }
    >
      <TagsEditor
        tags={tags}
        keyErrors={hasSubmitted ? validateTags(tags) : []}
        onChange={onChange}
      />
    </Container>
  );
}
