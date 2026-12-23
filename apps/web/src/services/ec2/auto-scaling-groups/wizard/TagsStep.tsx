import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { GroupTagsEditor } from '../GroupTagsEditor';
import type { TagErrors, WizardTag } from './asg-wizard-model';

interface TagsStepProps {
  tags: WizardTag[];
  errors: TagErrors;
  onChange: (tags: WizardTag[]) => void;
}

/** Step 6: tags, each optionally copied to the instances it launches. */
export function TagsStep({ tags, errors, onChange }: TagsStepProps) {
  return (
    <Container
      header={
        <Header variant="h2" counter={`(${tags.length})`}>
          Tags
        </Header>
      }
    >
      <GroupTagsEditor tags={tags} errors={errors} onChange={onChange} />
    </Container>
  );
}
