import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import type { TagEntry } from './queue-form-model';

interface TagsSectionProps {
  tags: TagEntry[];
  keyErrors: Record<number, string>;
  onChange: (tags: TagEntry[]) => void;
}

export function TagsSection({ tags, keyErrors, onChange }: TagsSectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Tags" />}
          description={
            'A tag is a label assigned to an AWS resource. Use tags to search and filter your ' +
            'resources or track your AWS costs.'
          }
        >
          Tags - <i>Optional</i>
        </Header>
      }
    >
      <TagsEditor tags={tags} keyErrors={keyErrors} onChange={onChange} />
    </Container>
  );
}
