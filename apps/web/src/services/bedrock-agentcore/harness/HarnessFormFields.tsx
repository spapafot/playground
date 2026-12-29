import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { CollapsibleSection } from '../components/CollapsibleSection';
import { OptionalLabel } from '../components/OptionalLabel';
import { RolePermissionsFields } from '../components/RolePermissionsFields';
import { SKILLS_DESCRIPTION } from './AddSkillPanel';
import { AdvancedSection } from './AdvancedSection';
import {
  type HarnessFormErrors,
  type HarnessFormValues,
  MAX_SYSTEM_PROMPT_LENGTH,
} from './harness-form';
import type { Harness } from './harness-types';
import { HarnessModelField } from './HarnessModelField';
import { HooksSection } from './HooksSection';
import { MemorySection } from './MemorySection';
import { SkillsEditor } from './SkillsEditor';
import { ToolsSection } from './ToolsSection';

interface HarnessFormFieldsProps {
  values: HarnessFormValues;
  /** The errors to show: null until the first submit. */
  errors: HarnessFormErrors | null;
  onChange: (changes: Partial<HarnessFormValues>) => void;
  /** On the update form: the harness that the form changes. */
  storedHarness?: Harness;
  defaultRoleName: string;
}

function NameContainer({ values, errors, onChange }: HarnessFormFieldsProps) {
  return (
    <Container header={<Header variant="h2">Harness name</Header>}>
      <SpaceBetween size="s">
        <FormField
          label="Name"
          constraintText="Valid characters are a-z, A-Z, 0-9, _ (underscore). The name must begin with a letter and can have up to 40 characters."
          errorText={errors?.name}
        >
          <Input
            value={values.name}
            placeholder="Enter harness name"
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
        <Alert type="info">Harness name can not be edited after it is created.</Alert>
      </SpaceBetween>
    </Container>
  );
}

function ModelSection({ values, errors, onChange }: HarnessFormFieldsProps) {
  return (
    <CollapsibleSection
      header="Model and system prompt"
      description="Configure the model your Harness uses to reason and generate responses. Define a system prompt to set the Harness's behavior, persona, and instructions across all sessions."
      hasError={Boolean(errors?.modelId ?? errors?.systemPrompt)}
    >
      <SpaceBetween size="l">
        <HarnessModelField
          modelId={values.modelId}
          otherModel={values.otherModel}
          onChange={(modelId) => onChange({ modelId })}
          errorText={errors?.modelId}
          description={
            values.otherModel &&
            !values.modelId &&
            'A model of Amazon Bedrock takes the place of this one.'
          }
        />
        <FormField
          label={<OptionalLabel>System prompt</OptionalLabel>}
          description="Provide system-level instructions that define how the Harness should behave and respond. Leave this empty to use the default instructions that Harness applies."
          constraintText={`${values.systemPrompt.length}/${MAX_SYSTEM_PROMPT_LENGTH} characters`}
          errorText={errors?.systemPrompt}
        >
          <Textarea
            value={values.systemPrompt}
            placeholder="Leave empty to use the default Harness instructions"
            rows={6}
            onChange={({ detail }) => onChange({ systemPrompt: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </CollapsibleSection>
  );
}

/** The sections of the create and the update form. */
export function HarnessFormFields(props: HarnessFormFieldsProps) {
  const { values, errors, onChange, storedHarness, defaultRoleName } = props;
  return (
    <SpaceBetween size="l">
      {!storedHarness && <NameContainer {...props} />}
      <ModelSection {...props} />
      <MemorySection
        values={values}
        errors={errors}
        onChange={onChange}
        storedHarness={storedHarness}
      />
      <ToolsSection
        toolKeys={values.toolKeys}
        storedTools={storedHarness?.tools ?? []}
        onChange={(toolKeys) => onChange({ toolKeys })}
      />
      <CollapsibleSection
        header="Skills"
        isOptional
        count={values.skills.length}
        startsOpen={false}
        description={SKILLS_DESCRIPTION}
        hasError={Boolean(errors?.skills)}
      >
        <SkillsEditor
          skills={values.skills}
          errors={errors?.skills}
          onChange={(skills) => onChange({ skills })}
          role={values.role}
        />
      </CollapsibleSection>
      <HooksSection
        hooks={values.hooks}
        errors={errors?.hooks}
        onChange={(hooks) => onChange({ hooks })}
      />
      <AdvancedSection values={values} errors={errors} onChange={onChange} />
      <CollapsibleSection
        header="Permissions"
        startsOpen={false}
        description="Configure IAM permissions for resource access."
        hasError={Boolean(errors?.role)}
      >
        <RolePermissionsFields
          role={values.role}
          defaultRoleName={defaultRoleName}
          errorText={errors?.role}
          onChange={(role) => onChange({ role })}
        />
      </CollapsibleSection>
    </SpaceBetween>
  );
}
