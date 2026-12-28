import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import { isS3Uri } from '../../../components/s3-location';
import { EntryList } from '../components/EntryList';
import { S3LocationField } from '../components/S3LocationField';
import { newRoleUriError, type ServiceRoleChoice } from '../components/service-role';
import {
  describeSkill,
  NEW_SKILL,
  skillBucketArn,
  type SkillErrors,
  skillObjectsArn,
  type SkillValues,
} from './skill-values';

interface SkillsFieldsProps {
  skills: SkillValues[];
  errors: SkillErrors[] | undefined;
  onChange: (skills: SkillValues[]) => void;
  /** A role that the save makes gets the permission it needs. */
  role: ServiceRoleChoice;
}

function permissionHint(uri: string, role: ServiceRoleChoice): string | undefined {
  if (newRoleUriError(role, uri)) return undefined;
  if (role.mode === 'new') {
    return 'The new service role gets permission to read it (s3:GetObject) and to list its bucket (s3:ListBucket).';
  }
  const objects = isS3Uri(uri) ? skillObjectsArn(uri) : 'its objects';
  const bucket = isS3Uri(uri) ? skillBucketArn(uri) : 'its bucket';
  return `The service role needs s3:GetObject on ${objects} and s3:ListBucket on ${bucket}. Playground doesn't change an existing role: if a permission is missing, add it in IAM.`;
}

/** The list of skills with "Add skill". */
export function SkillEntries({ skills, errors, onChange, role }: SkillsFieldsProps) {
  return (
    <EntryList entries={skills} noun="skill" newEntry={NEW_SKILL} onChange={onChange}>
      {({ uri, kept }, index, update) =>
        kept ? (
          <Box>
            {describeSkill(kept)}. The harness keeps this skill, but the emulator doesn&apos;t read
            it.
          </Box>
        ) : (
          <FormField
            label="S3 URI"
            description="The folder of the skill."
            constraintText={permissionHint(uri, role)}
            errorText={errors?.[index]?.uri}
          >
            <S3LocationField
              ariaLabel={`S3 URI of skill ${index + 1}`}
              value={uri}
              placeholder="s3://bucket/skills/my-skill/"
              invalid={Boolean(errors?.[index]?.uri)}
              onChange={(changed) => update({ uri: changed })}
            />
          </FormField>
        )
      }
    </EntryList>
  );
}

/** Built without a capture: the instructions in Amazon S3 that the agent gets. */
export function SkillsFields(props: SkillsFieldsProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Instructions in Amazon S3 that the agent gets with its prompt."
        >
          Skills
        </Header>
      }
    >
      <SkillEntries {...props} />
    </Container>
  );
}
