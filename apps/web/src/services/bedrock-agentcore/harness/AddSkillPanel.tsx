import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { CollapsibleSection } from '../components/CollapsibleSection';
import { FormPanel } from '../components/FormPanel';
import { S3FolderInput } from '../components/S3FolderInput';
import type { ServiceRoleChoice } from '../components/service-role';
import { useListEdits } from '../components/use-list-edits';
import { NEW_SKILL, type SkillValues, validateSkills } from './skill-values';

export const SKILLS_DESCRIPTION =
  'Attach skills to provide your Harness with additional knowledge and capabilities at runtime. Skills are bundles of files and scripts that the Harness can reference and execute during a session.';

interface AddSkillPanelProps {
  skills: SkillValues[];
  role: ServiceRoleChoice;
  onSave: (skills: SkillValues[]) => void;
  onDismiss: () => void;
}

/** "Add skill" with the skills in Amazon S3. Mount it only while it is open. */
export function AddSkillPanel({ skills, role, onSave, onDismiss }: AddSkillPanelProps) {
  const { entries, values, add, change, remove } = useListEdits(skills);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateSkills(values, role, skills);
  const uriCount = values.filter(({ kept, uri }) => !kept && uri.trim()).length;

  function save(): void {
    setHasSubmitted(true);
    if (!errors) onSave(values);
  }

  return (
    <FormPanel header="Add skill" onSave={save} onDismiss={onDismiss}>
      <SpaceBetween size="m">
        <Box color="text-body-secondary">{SKILLS_DESCRIPTION}</Box>
        <CollapsibleSection header="S3" count={uriCount}>
          <SpaceBetween size="m">
            <Box color="text-body-secondary">Select skills from Amazon S3.</Box>
            {/* The other skills keep their place in the list, but have no fields */}
            {entries.map(({ key, value }, index) => {
              if (value.kept) return null;
              const error = hasSubmitted ? errors?.[index]?.uri : undefined;
              return (
                <FormField key={key} errorText={error} stretch>
                  <S3FolderInput
                    ariaLabel={`S3 URI of skill ${index + 1}`}
                    value={value.uri}
                    invalid={Boolean(error)}
                    onChange={(uri) => change(key, { ...value, uri })}
                  >
                    <Button
                      formAction="none"
                      iconName="remove"
                      ariaLabel={`Remove S3 URI ${index + 1}`}
                      onClick={() => remove(key)}
                    />
                  </S3FolderInput>
                </FormField>
              );
            })}
            <Button formAction="none" onClick={() => add(NEW_SKILL)}>
              Add S3 URL
            </Button>
          </SpaceBetween>
        </CollapsibleSection>
      </SpaceBetween>
    </FormPanel>
  );
}
