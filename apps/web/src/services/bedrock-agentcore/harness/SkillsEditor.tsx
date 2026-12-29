import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { isS3Uri } from '../../../components/s3-location';
import { EntrySummaries } from '../components/EntrySummaries';
import { newRoleUriError, type ServiceRoleChoice } from '../components/service-role';
import { AddSkillPanel } from './AddSkillPanel';
import {
  describeSkill,
  skillBucketArn,
  type SkillErrors,
  skillObjectsArn,
  type SkillValues,
  toSkill,
} from './skill-values';

interface SkillsEditorProps {
  skills: SkillValues[];
  errors: SkillErrors[] | undefined;
  onChange: (skills: SkillValues[]) => void;
  /** A role that the save makes gets the permission it needs. */
  role: ServiceRoleChoice;
}

function skillHint({ uri, kept }: SkillValues, role: ServiceRoleChoice): string | undefined {
  if (kept) return "The harness keeps this skill, but the emulator doesn't read it.";
  if (newRoleUriError(role, uri) || !isS3Uri(uri)) return undefined;
  return role.mode === 'new'
    ? 'The new service role gets permission to read it (s3:GetObject) and to list its bucket (s3:ListBucket).'
    : `The service role needs s3:GetObject on ${skillObjectsArn(uri)} and s3:ListBucket on ${skillBucketArn(uri)}. Playground doesn't change an existing role: if a permission is missing, add it in IAM.`;
}

/** The skills of a harness or of a chat, with "Add skill". */
export function SkillsEditor({ skills, errors, onChange, role }: SkillsEditorProps) {
  const [isAdding, setIsAdding] = useState(false);
  return (
    <SpaceBetween size="s">
      {skills.length > 0 && (
        <EntrySummaries
          entries={skills}
          noun="skill"
          errorText={(index) => errors?.[index]?.uri}
          onRemove={(index) => onChange(skills.filter((_skill, other) => other !== index))}
        >
          {(skill) => (
            <>
              <div>{describeSkill(toSkill(skill))}</div>
              <Box color="text-body-secondary" fontSize="body-s">
                {skillHint(skill, role)}
              </Box>
            </>
          )}
        </EntrySummaries>
      )}
      <Button formAction="none" onClick={() => setIsAdding(true)}>
        Add skill
      </Button>
      {isAdding && (
        <AddSkillPanel
          skills={skills}
          role={role}
          onDismiss={() => setIsAdding(false)}
          onSave={(saved) => {
            onChange(saved);
            setIsAdding(false);
          }}
        />
      )}
    </SpaceBetween>
  );
}
