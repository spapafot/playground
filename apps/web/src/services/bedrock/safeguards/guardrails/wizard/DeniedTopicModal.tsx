import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import type { DeniedTopic } from '../../safeguards-types';
import { parseExamples, validateTopic } from '../guardrail-form';

interface DeniedTopicModalProps {
  /** The topic to edit; null adds a new one. */
  topic: DeniedTopic | null;
  /** The other topics' names, which this one may not take. */
  otherNames: readonly string[];
  onSave: (topic: DeniedTopic) => void;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function DeniedTopicModal({ topic, otherNames, onSave, onDismiss }: DeniedTopicModalProps) {
  const [name, setName] = useState(topic?.name ?? '');
  const [definition, setDefinition] = useState(topic?.definition ?? '');
  const [examplesText, setExamplesText] = useState(topic?.examples.join('\n') ?? '');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const draft: DeniedTopic = {
    name: name.trim(),
    definition,
    examples: parseExamples(examplesText),
  };
  const errors = hasSubmitted ? validateTopic(draft, otherNames) : {};
  const title = topic ? 'Edit denied topic' : 'Add denied topic';

  function save(): void {
    setHasSubmitted(true);
    const validation = validateTopic(draft, otherNames);
    if (validation.name || validation.definition || validation.examples) return;
    onSave(draft);
  }

  return (
    <Modal
      visible
      header={title}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" onClick={save}>
              {topic ? 'Save' : 'Add'}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Name"
          constraintText="Valid characters are a-z, A-Z, 0-9, space, _ (underscore), - (hyphen), !, ? and . (period). The name can have up to 100 characters."
          errorText={errors.name}
        >
          <Input value={name} onChange={({ detail }) => setName(detail.value)} />
        </FormField>
        <FormField
          label="Definition"
          description="Describe the topic the guardrail denies."
          constraintText="The definition can have up to 200 characters."
          errorText={errors.definition}
        >
          <Textarea value={definition} onChange={({ detail }) => setDefinition(detail.value)} />
        </FormField>
        <FormField
          label={
            <>
              Sample phrases - <i>optional</i>
            </>
          }
          description="Enter one phrase per line."
          constraintText="Add up to 5 phrases of up to 100 characters each."
          errorText={errors.examples}
        >
          <Textarea value={examplesText} onChange={({ detail }) => setExamplesText(detail.value)} />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
