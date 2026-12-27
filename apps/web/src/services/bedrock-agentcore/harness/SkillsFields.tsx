import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { ApiKeyProviderField } from '../components/CredentialProviderField';
import { EntryList } from '../components/EntryList';
import { OptionalLabel } from '../components/OptionalLabel';
import { S3LocationField } from '../components/S3LocationField';
import {
  NEW_SKILL,
  SKILL_TYPE_LABELS,
  type SkillErrors,
  type SkillType,
  type SkillValues,
} from './skill-values';

interface SkillFieldsProps {
  skill: SkillValues;
  errors: SkillErrors | undefined;
  onChange: (changes: Partial<SkillValues>) => void;
}

const TYPE_OPTIONS = (Object.keys(SKILL_TYPE_LABELS) as SkillType[]).map((type) => ({
  value: type,
  label: SKILL_TYPE_LABELS[type],
}));

function RepositoryFields({ skill, errors, onChange }: SkillFieldsProps) {
  return (
    <SpaceBetween size="l">
      <ColumnLayout columns={2}>
        <FormField label="Repository URL" errorText={errors?.url}>
          <Input
            value={skill.url}
            placeholder="https://<server>/<repository>.git"
            onChange={({ detail }) => onChange({ url: detail.value })}
          />
        </FormField>
        <FormField
          label={<OptionalLabel>Path in the repository</OptionalLabel>}
          description="The folder of the skill."
        >
          <Input
            value={skill.repositoryPath}
            placeholder="skills/my-skill"
            onChange={({ detail }) => onChange({ repositoryPath: detail.value })}
          />
        </FormField>
      </ColumnLayout>
      <ApiKeyProviderField
        value={skill.credentialArn}
        noneLabel="No credentials (public repository)"
        errorText={errors?.credentialArn}
        onChange={(credentialArn) => onChange({ credentialArn })}
      />
      {skill.credentialArn && (
        <FormField
          label={<OptionalLabel>User name</OptionalLabel>}
          constraintText="Without one, the harness uses oauth2."
        >
          <Input
            value={skill.username}
            onChange={({ detail }) => onChange({ username: detail.value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

function LocationFields(props: SkillFieldsProps) {
  const { skill, errors, onChange } = props;
  switch (skill.type) {
    case 'S3':
      return (
        <FormField
          label="S3 URI"
          description="The folder of the skill. The service role needs s3:GetObject for it. A new role doesn't have that permission yet."
          errorText={errors?.uri}
        >
          <S3LocationField
            ariaLabel="S3 URI"
            value={skill.uri}
            placeholder="s3://bucket/skills/my-skill/"
            invalid={Boolean(errors?.uri)}
            onChange={(uri) => onChange({ uri })}
          />
        </FormField>
      );
    case 'GIT':
      return <RepositoryFields {...props} />;
    case 'PATH':
      return (
        <FormField label="Path" errorText={errors?.path}>
          <Input
            value={skill.path}
            placeholder="/opt/skills/my-skill"
            onChange={({ detail }) => onChange({ path: detail.value })}
          />
        </FormField>
      );
    case 'AWS':
      return (
        <FormField
          label={<OptionalLabel>Paths</OptionalLabel>}
          description="Enter one path per line. Without a path, the harness gets all skills of AWS."
          errorText={errors?.awsPaths}
        >
          <Textarea
            value={skill.awsPaths}
            placeholder="core-skills/*"
            rows={3}
            onChange={({ detail }) => onChange({ awsPaths: detail.value })}
          />
        </FormField>
      );
  }
}

/** Built without a capture: where the harness gets its skills from. */
export function SkillsFields({
  skills,
  errors,
  onChange,
}: {
  skills: SkillValues[];
  errors: SkillErrors[] | undefined;
  onChange: (skills: SkillValues[]) => void;
}) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Instructions that the agent gets with its prompt. The emulator reads only skills in Amazon S3. It keeps the others but doesn't use them."
        >
          Skills
        </Header>
      }
    >
      <EntryList entries={skills} noun="skill" newEntry={NEW_SKILL} onChange={onChange}>
        {(skill, index, update) => (
          <SpaceBetween size="l">
            <FormField label="Source">
              <Select
                selectedOption={TYPE_OPTIONS.find(({ value }) => value === skill.type) ?? null}
                options={TYPE_OPTIONS}
                onChange={({ detail }) =>
                  update({ type: detail.selectedOption.value as SkillType })
                }
              />
            </FormField>
            <LocationFields skill={skill} errors={errors?.[index]} onChange={update} />
          </SpaceBetween>
        )}
      </EntryList>
    </Container>
  );
}
