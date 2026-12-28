import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';

import {
  EMPTY_PHRASE,
  PHRASE_CONSTRAINT,
  type PhraseDraft,
  type PhraseErrors,
} from './vocabulary-form';

interface PhrasesEditorProps {
  phrases: PhraseDraft[];
  /** Shown once the form was submitted; one entry per row. */
  errors: PhraseErrors[];
  maxPhrases: number;
  onChange: (phrases: PhraseDraft[]) => void;
}

/** One row for each phrase, with what the transcript shows for it. */
export function PhrasesEditor({ phrases, errors, maxPhrases, onChange }: PhrasesEditorProps) {
  const remaining = Math.max(maxPhrases - phrases.length, 0);

  function update(index: number, changes: Partial<PhraseDraft>): void {
    onChange(
      phrases.map((phrase, rowIndex) => (rowIndex === index ? { ...phrase, ...changes } : phrase)),
    );
  }

  return (
    <AttributeEditor
      items={phrases}
      addButtonText="Add new phrase"
      removeButtonText="Remove"
      removeButtonAriaLabel={(phrase) => `Remove ${phrase.text || 'phrase'}`}
      empty="No phrases"
      disableAddButton={remaining === 0}
      additionalInfo={`You can add up to ${remaining} more phrases.`}
      onAddButtonClick={() => onChange([...phrases, EMPTY_PHRASE])}
      onRemoveButtonClick={({ detail }) =>
        onChange(phrases.filter((_phrase, index) => index !== detail.itemIndex))
      }
      definition={[
        {
          label: 'Add phrase',
          constraintText: PHRASE_CONSTRAINT,
          control: (phrase, index) => (
            <Input
              value={phrase.text}
              ariaLabel={`Phrase ${index + 1}`}
              placeholder="Enter phrase"
              invalid={Boolean(errors[index]?.text)}
              onChange={({ detail }) => update(index, { text: detail.value })}
            />
          ),
          errorText: (_phrase, index) => errors[index]?.text,
        },
        {
          label: (
            <>
              Add display as - <i>optional</i>
            </>
          ),
          constraintText: PHRASE_CONSTRAINT,
          control: (phrase, index) => (
            <Input
              value={phrase.displayAsText}
              ariaLabel={`Display phrase ${index + 1} as`}
              placeholder="Enter display as"
              invalid={Boolean(errors[index]?.displayAsText)}
              onChange={({ detail }) => update(index, { displayAsText: detail.value })}
            />
          ),
          errorText: (_phrase, index) => errors[index]?.displayAsText,
        },
      ]}
    />
  );
}
