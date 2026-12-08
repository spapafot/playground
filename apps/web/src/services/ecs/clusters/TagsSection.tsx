import ExpandableSection from '@cloudscape-design/components/expandable-section';

import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import type { TagDraft } from '../../../utils/tags';

interface TagsSectionProps {
  /** "Tags help you to identify and organize your clusters." */
  description: string;
  tags: TagDraft[];
  keyErrors: Array<string | null>;
  onChange: (tags: TagDraft[]) => void;
}

/** The collapsed "Tags - optional" container of the ECS create forms. */
export function TagsSection({ description, tags, keyErrors, onChange }: TagsSectionProps) {
  return (
    <ExpandableSection
      variant="container"
      headerText={
        <>
          Tags - <i>optional</i>
        </>
      }
      headerInfo={<InfoLink topic="Tags" />}
      headerDescription={description}
    >
      <TagsEditor tags={tags} keyErrors={keyErrors} onChange={onChange} addButtonText="Add tag" />
    </ExpandableSection>
  );
}
