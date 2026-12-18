import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { JsonEditor } from '../../../components/JsonEditor';
import { MAX_PIPE_FILTERS } from './pipe-form-model';

const EDITOR_HEIGHT_PX = 140;
const NEW_FILTER = '{\n  "body": {\n    \n  }\n}';

interface PipeFilterStepProps {
  filters: string[];
  /** One entry per filter. Empty until the step was submitted. */
  errors: Array<string | null>;
  onChange: (filters: string[]) => void;
}

export function PipeFilterStep({ filters, errors, onChange }: PipeFilterStepProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="A record enters the pipe when one of the event patterns matches it. The other records are removed from a queue, and skipped in a stream."
        >
          Event patterns
        </Header>
      }
    >
      <SpaceBetween size="l">
        {filters.length === 0 && (
          <Box color="text-body-secondary">No filters. Every record enters the pipe.</Box>
        )}
        {filters.map((filter, index) => (
          <FormField
            // The filters have no identity of their own, only a position
            key={index}
            label={`Event pattern ${index + 1}`}
            secondaryControl={
              <Button
                formAction="none"
                ariaLabel={`Remove event pattern ${index + 1}`}
                onClick={() => onChange(filters.filter((_filter, other) => other !== index))}
              >
                Remove
              </Button>
            }
            stretch
          >
            <JsonEditor
              ariaLabel={`Event pattern ${index + 1}`}
              value={filter}
              height={EDITOR_HEIGHT_PX}
              errorText={errors[index] ?? undefined}
              onChange={(text) =>
                onChange(filters.map((current, other) => (other === index ? text : current)))
              }
            />
          </FormField>
        ))}
        <Button
          formAction="none"
          disabled={filters.length >= MAX_PIPE_FILTERS}
          disabledReason={`A pipe can have up to ${MAX_PIPE_FILTERS} filters.`}
          onClick={() => onChange([...filters, NEW_FILTER])}
        >
          Add filter
        </Button>
      </SpaceBetween>
    </Container>
  );
}
