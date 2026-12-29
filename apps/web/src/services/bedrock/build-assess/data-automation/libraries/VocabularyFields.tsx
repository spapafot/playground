import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import Textarea from '@cloudscape-design/components/textarea';

import { DESCRIPTION_CONSTRAINT } from './library-form';
import { isVocabularyLanguage, LANGUAGE_OPTIONS } from './library-format';
import type { VocabularyLanguage } from './library-types';

interface VocabularyLanguageFieldProps {
  value: VocabularyLanguage | null;
  errorText?: string | null;
  onChange: (language: VocabularyLanguage) => void;
}

export function VocabularyLanguageField({
  value,
  errorText,
  onChange,
}: VocabularyLanguageFieldProps) {
  return (
    <FormField
      label="Language"
      description="AWS allows only the characters of the language's character set. The emulator does not check them."
      errorText={errorText ?? undefined}
    >
      <Select
        selectedOption={LANGUAGE_OPTIONS.find((option) => option.value === value) ?? null}
        options={LANGUAGE_OPTIONS}
        placeholder="Select language"
        invalid={Boolean(errorText)}
        onChange={({ detail }) => {
          const language = detail.selectedOption.value ?? null;
          if (isVocabularyLanguage(language)) onChange(language);
        }}
      />
    </FormField>
  );
}

interface VocabularyDescriptionFieldProps {
  value: string;
  errorText?: string | null;
  onChange: (description: string) => void;
}

/** Playground's own: the console has no field for the description that the API takes. */
export function VocabularyDescriptionField({
  value,
  errorText,
  onChange,
}: VocabularyDescriptionFieldProps) {
  return (
    <FormField
      label={
        <>
          Description - <i>optional</i>
        </>
      }
      constraintText={DESCRIPTION_CONSTRAINT}
      errorText={errorText ?? undefined}
    >
      <Textarea
        value={value}
        ariaLabel="Description"
        placeholder="Enter a description"
        invalid={Boolean(errorText)}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
