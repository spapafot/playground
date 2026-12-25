import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { GuardrailFormValues } from '../guardrail-form';
import { limitText, PROFANITY_LIST } from '../limited-checks';
import { LimitNote } from '../LimitNote';

interface WordFiltersStepProps {
  values: GuardrailFormValues;
  wordErrors: Array<string | null>;
  onChange: (change: Partial<GuardrailFormValues>) => void;
}

/** Step 4, built without a capture from the CreateGuardrail word policy. */
export function WordFiltersStep({ values, wordErrors, onChange }: WordFiltersStepProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Profanity filter</Header>}>
        <Checkbox
          checked={values.profanityFilter}
          description="Enable this feature to block profane words in user inputs and model responses. The list of words is based on the global definition of profanity and is subject to change."
          onChange={({ detail }) => onChange({ profanityFilter: detail.checked })}
        >
          Filter profanity
        </Checkbox>
        {values.profanityFilter && (
          <LimitNote
            limitedChecks={values.limitedChecks}
            list="profanityFilter"
            entry={PROFANITY_LIST}
          />
        )}
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Block the words and phrases you add in user inputs and model responses."
          >
            Custom words and phrases
          </Header>
        }
      >
        <AttributeEditor
          items={values.words}
          definition={[
            {
              label: 'Word or phrase',
              control: (word, index) => (
                <Input
                  value={word}
                  ariaLabel={`Word or phrase ${index + 1}`}
                  onChange={({ detail }) =>
                    onChange({
                      words: values.words.map((current, position) =>
                        position === index ? detail.value : current,
                      ),
                    })
                  }
                />
              ),
              constraintText: (word) => limitText(values.limitedChecks, 'words', word),
              errorText: (_word, index) => wordErrors[index],
            },
          ]}
          addButtonText="Add word or phrase"
          removeButtonText="Remove"
          empty="No words or phrases added."
          additionalInfo="Each word or phrase can have up to 100 characters."
          onAddButtonClick={() => onChange({ words: [...values.words, ''] })}
          onRemoveButtonClick={({ detail }) =>
            onChange({ words: values.words.filter((_word, index) => index !== detail.itemIndex) })
          }
        />
      </Container>
    </SpaceBetween>
  );
}
