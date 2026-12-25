import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { ReservedTags } from '../../../components/ReservedTags';
import { TagsEditor } from '../../../components/TagsEditor';
import type { TagEntry } from './queue-form-model';

interface TagsSectionProps {
  tags: TagEntry[];
  keyErrors: Record<number, string>;
  /** The tags of the queue that is edited, for those that AWS set. */
  storedTags?: Record<string, string>;
  onChange: (tags: TagEntry[]) => void;
}

export function TagsSection({ tags, keyErrors, storedTags = {}, onChange }: TagsSectionProps) {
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
      <SpaceBetween size="m">
        <ReservedTags tags={storedTags} />
        <TagsEditor tags={tags} keyErrors={keyErrors} onChange={onChange} />
      </SpaceBetween>
    </Container>
  );
}
