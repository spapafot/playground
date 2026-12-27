import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { InfoLink } from '../../../../../components/InfoLink';
import { TagsEditor } from '../../../../../components/TagsEditor';
import { KmsKeyFields } from '../../../components/KmsKeyFields';
import type { DetailsErrors, GuardrailFormValues } from '../guardrail-form';
import { CrossRegionFields } from './CrossRegionFields';
import { OptionalSection } from './OptionalSection';

const MESSAGE_CONSTRAINT = 'The message can have up to 500 characters.';
const MESSAGE_PLACEHOLDER =
  'Example - Sorry, please ask questions related to credit card inquiries.';

interface GuardrailDetailsStepProps {
  values: GuardrailFormValues;
  errors: DetailsErrors;
  /** Tags are set on create only; the details page manages them afterwards. */
  showTags: boolean;
  onChange: (change: Partial<GuardrailFormValues>) => void;
}

/**
 * Step 1 "Provide guardrail details", from 34-create-guardrail.html. The capture shows the
 * optional sections closed.
 */
export function GuardrailDetailsStep({
  values,
  errors,
  showTags,
  onChange,
}: GuardrailDetailsStepProps) {
  const tagKeyErrors = Object.fromEntries(errors.tags.map((error, index) => [index, error]));
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Guardrail details</Header>}>
        <SpaceBetween size="l">
          <FormField
            stretch
            label="Name"
            constraintText="Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen). The name can have up to 50 characters."
            errorText={errors.name}
          >
            <Input
              value={values.name}
              placeholder="Enter name"
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
          <FormField
            stretch
            label={
              <>
                Description - <i>optional</i>
              </>
            }
            constraintText="The description can have up to 200 characters."
            errorText={errors.description}
          >
            <Textarea
              value={values.description}
              placeholder="Enter description"
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
          <FormField
            stretch
            label="Messaging for blocked prompts"
            description="Enter a message to display if your guardrail blocks the user prompt."
            constraintText={MESSAGE_CONSTRAINT}
            errorText={errors.blockedInputMessaging}
          >
            <Textarea
              value={values.blockedInputMessaging}
              placeholder={MESSAGE_PLACEHOLDER}
              onChange={({ detail }) => onChange({ blockedInputMessaging: detail.value })}
            />
          </FormField>
          <Checkbox
            checked={values.sameMessageForResponses}
            onChange={({ detail }) => onChange({ sameMessageForResponses: detail.checked })}
          >
            Apply the same blocked message for responses
          </Checkbox>
          {!values.sameMessageForResponses && (
            <FormField
              stretch
              label="Messaging for blocked responses"
              description="Enter a message to display if your guardrail blocks the model response."
              constraintText={MESSAGE_CONSTRAINT}
              errorText={errors.blockedOutputsMessaging}
            >
              <Textarea
                value={values.blockedOutputsMessaging}
                placeholder={MESSAGE_PLACEHOLDER}
                onChange={({ detail }) => onChange({ blockedOutputsMessaging: detail.value })}
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
      <OptionalSection
        title="Cross-Region inference"
        info={<InfoLink topic="Cross-Region inference" />}
        isUsed={values.crossRegionEnabled}
        hasError={false}
      >
        <CrossRegionFields values={values} onChange={onChange} />
      </OptionalSection>
      <OptionalSection
        title="KMS key selection"
        isUsed={values.kmsKey.usesCustomKey}
        hasError={Boolean(errors.kmsKeyArn)}
      >
        <KmsKeyFields
          value={values.kmsKey}
          errorText={errors.kmsKeyArn}
          onChange={(kmsKey) => onChange({ kmsKey })}
        />
      </OptionalSection>
      {showTags && (
        <OptionalSection
          title="Tags"
          isUsed={values.tags.length > 0}
          hasError={errors.tags.some(Boolean)}
        >
          <TagsEditor
            tags={values.tags}
            keyErrors={tagKeyErrors}
            onChange={(tags) => onChange({ tags })}
            additionalInfo={(remaining) => `You can add up to ${remaining} more tags.`}
          />
        </OptionalSection>
      )}
    </SpaceBetween>
  );
}
