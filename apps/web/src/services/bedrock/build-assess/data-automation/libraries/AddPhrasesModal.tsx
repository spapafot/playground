import FormField from '@cloudscape-design/components/form-field';
import { useState } from 'react';

import { FormModal } from '../../../../../components/FormModal';
import { hasErrors } from '../../../components/form-errors';
import { PhrasesEditor } from './PhrasesEditor';
import { EMPTY_PHRASE, type PhraseDraft, validatePhrase } from './vocabulary-form';

interface AddPhrasesModalProps {
  /** How many more phrases the list can take. */
  maxPhrases: number;
  onAdd: (phrases: PhraseDraft[]) => void;
  onDismiss: () => void;
}

/** "Add phrases" of a list. Nothing is saved before "Save updates". Mount it only while open. */
export function AddPhrasesModal({ maxPhrases, onAdd, onDismiss }: AddPhrasesModalProps) {
  const [phrases, setPhrases] = useState<PhraseDraft[]>([EMPTY_PHRASE]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = phrases.map(validatePhrase);

  function add(): void {
    setHasSubmitted(true);
    if (phrases.length === 0 || hasErrors(errors)) return;
    onAdd(phrases);
  }

  return (
    <FormModal
      header="Add phrases"
      saveLabel="Add phrases"
      saving={false}
      size="large"
      onSave={add}
      onDismiss={onDismiss}
    >
      <FormField
        stretch
        errorText={hasSubmitted && phrases.length === 0 ? 'Add at least one phrase.' : undefined}
      >
        <PhrasesEditor
          phrases={phrases}
          errors={hasSubmitted ? errors : []}
          maxPhrases={maxPhrases}
          onChange={setPhrases}
        />
      </FormField>
    </FormModal>
  );
}
