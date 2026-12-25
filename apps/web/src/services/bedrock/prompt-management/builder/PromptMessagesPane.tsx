import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import type { PromptFormErrors, PromptFormValues } from '../prompt-form';
import { CACHE_POINT_TEXT, OTHER_CONTENT_TEXT, roleLabel } from '../prompt-format';

const MESSAGE_ROWS = 5;
const SYSTEM_ROWS = 3;

interface PromptMessagesPaneProps {
  values: PromptFormValues;
  errors: PromptFormErrors | null;
  isReadOnly: boolean;
  hasCachePoint: boolean;
  onChange: (changes: Partial<PromptFormValues>) => void;
}

/** The "Prompt" pane: the system prompt and the messages, the last one being the prompt itself. */
export function PromptMessagesPane({
  values: { system, messages },
  errors,
  isReadOnly,
  hasCachePoint,
  onChange,
}: PromptMessagesPaneProps) {
  function changeMessage(index: number, text: string): void {
    onChange({
      messages: messages.map((message, position) =>
        position === index ? { ...message, text } : message,
      ),
    });
  }

  function addMessage(): void {
    const role = messages.at(-1)?.role === 'user' ? 'assistant' : 'user';
    onChange({ messages: [...messages, { role, text: '' }] });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Use double curly braces for a variable, as in {{variable}}."
        >
          Prompt
        </Header>
      }
    >
      <SpaceBetween size="l">
        {isReadOnly && <Alert type="info">{OTHER_CONTENT_TEXT}</Alert>}
        {hasCachePoint && <Alert type="info">{CACHE_POINT_TEXT}</Alert>}
        {errors?.variables && <Alert type="error">{errors.variables}</Alert>}
        <FormField
          stretch
          label={
            <>
              System prompt - <i>optional</i>
            </>
          }
        >
          <Textarea
            value={system}
            rows={SYSTEM_ROWS}
            readOnly={isReadOnly}
            placeholder="Enter instructions, a role or a tone for the model"
            onChange={({ detail }) => onChange({ system: detail.value })}
          />
        </FormField>
        {messages.map(({ role, text }, index) => (
          <FormField
            key={index}
            stretch
            label={`${roleLabel(role)} message ${index + 1}`}
            errorText={errors?.messages[index]}
            secondaryControl={
              messages.length > 1 && !isReadOnly ? (
                <Button
                  iconName="remove"
                  variant="icon"
                  formAction="none"
                  ariaLabel={`Remove message ${index + 1}`}
                  onClick={() =>
                    onChange({
                      messages: messages.filter((_message, position) => position !== index),
                    })
                  }
                />
              ) : undefined
            }
          >
            <Textarea
              value={text}
              rows={MESSAGE_ROWS}
              readOnly={isReadOnly}
              placeholder={`Enter ${role === 'assistant' ? 'an assistant' : 'a user'} message`}
              onChange={({ detail }) => changeMessage(index, detail.value)}
            />
          </FormField>
        ))}
        {!isReadOnly && (
          <Button iconName="add-plus" formAction="none" onClick={addMessage}>
            Add message
          </Button>
        )}
      </SpaceBetween>
    </Container>
  );
}
