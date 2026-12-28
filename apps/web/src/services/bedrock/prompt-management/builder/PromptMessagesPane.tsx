import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import type { PromptFormErrors, PromptFormValues } from '../prompt-form';
import { OTHER_CONTENT_TEXT, roleLabel } from '../prompt-format';
import '../prompt-text.css';

const SINGLE_MESSAGE_ROWS = 16;
const MESSAGE_ROWS = 5;
const SYSTEM_ROWS = 3;

interface PromptMessagesPaneProps {
  values: PromptFormValues;
  errors: PromptFormErrors | null;
  isReadOnly: boolean;
  onChange: (changes: Partial<PromptFormValues>) => void;
}

/** "User message", then "Assistant message 2" and so on for the ones that were added. */
function messageLabel(role: string, index: number): string {
  const label = `${roleLabel(role)} message`;
  return index === 0 ? label : `${label} ${index + 1}`;
}

/** The "Prompt" pane: the system instructions and the messages, the last one being the prompt. */
export function PromptMessagesPane({
  values: { system, messages },
  errors,
  isReadOnly,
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
    <SpaceBetween size="l">
      <div>
        <Box variant="h2" padding={{ bottom: 's' }}>
          Prompt
        </Box>
        <Box color="text-body-secondary">
          Provide a text prompt. Create variables by enclosing a name with double curly braces, as
          in <span className="prompt-text__variable">{'{{variable}}'}</span>. In the Test variables
          section, you can specify values to replace the variables when testing.
        </Box>
      </div>
      {isReadOnly && <Alert type="info">{OTHER_CONTENT_TEXT}</Alert>}
      {errors?.variables && <Alert type="error">{errors.variables}</Alert>}
      <ExpandableSection
        defaultExpanded
        headerText={
          <>
            System instructions - <i>Optional</i>
          </>
        }
        headerDescription="Provide context or instructions for the model to consider before generating a response."
      >
        <Textarea
          value={system}
          rows={SYSTEM_ROWS}
          readOnly={isReadOnly}
          ariaLabel="System instructions"
          placeholder={
            'Enter system instructions. e.g. "You are a friendly customer service agent"'
          }
          onChange={({ detail }) => onChange({ system: detail.value })}
        />
      </ExpandableSection>
      {messages.map(({ role, text }, index) => (
        <FormField
          key={index}
          stretch
          // A single message is the prompt, so the console names it only for more of them
          label={messages.length > 1 ? messageLabel(role, index) : undefined}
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
            rows={messages.length > 1 ? MESSAGE_ROWS : SINGLE_MESSAGE_ROWS}
            readOnly={isReadOnly}
            ariaLabel={messageLabel(role, index)}
            placeholder={
              messages.length > 1
                ? `Enter ${role === 'assistant' ? 'an assistant' : 'a user'} message`
                : 'Enter prompt'
            }
            onChange={({ detail }) => changeMessage(index, detail.value)}
          />
        </FormField>
      ))}
      <Box color="text-body-secondary">
        You can add a maximum of 20 variables. When adding variables, valid characters are a-z, A-Z,
        0-9 and _ (underscore). The variable name must start with a letter and can have up to 100
        characters.
      </Box>
      {!isReadOnly && (
        <Button formAction="none" onClick={addMessage}>
          Add message
        </Button>
      )}
    </SpaceBetween>
  );
}
