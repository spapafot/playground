import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import type { Memory } from '../identity-memory-types';
import {
  EXPIRY_CONSTRAINT,
  type MemoryFormErrors,
  type MemoryFormValues,
  NAME_CONSTRAINT,
  NAMESPACE_CONSTRAINT,
  uneditableStrategyNames,
} from './memory-form';
import { StrategyEditor } from './StrategyEditor';

interface MemoryFieldsProps {
  values: MemoryFormValues;
  errors: MemoryFormErrors | null;
  onChange: (changes: Partial<MemoryFormValues>) => void;
  /** On the edit form: the memory that it changes. It keeps its name. */
  storedMemory?: Memory;
}

/** Built without a capture: the details and strategies containers of the memory forms. */
export function MemoryFields({ values, errors, onChange, storedMemory }: MemoryFieldsProps) {
  const keptStrategies = storedMemory ? uneditableStrategyNames(storedMemory) : [];
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Memory details</Header>}>
        <SpaceBetween size="l">
          {!storedMemory && (
            <FormField label="Name" constraintText={NAME_CONSTRAINT} errorText={errors?.name}>
              <Input
                value={values.name}
                placeholder="Enter a memory name"
                invalid={Boolean(errors?.name)}
                onChange={({ detail }) => onChange({ name: detail.value })}
              />
            </FormField>
          )}
          <FormField
            label={
              <>
                Description - <i>optional</i>
              </>
            }
            errorText={errors?.description}
          >
            <Textarea
              value={values.description}
              placeholder="Enter a description"
              rows={2}
              invalid={Boolean(errors?.description)}
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
          <FormField
            label="Short-term memory (raw event) expiration"
            description="The number of days the memory keeps the raw events of each session."
            constraintText={EXPIRY_CONSTRAINT}
            errorText={errors?.eventExpiryDays}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={values.eventExpiryDays}
              ariaLabel="Event expiration in days"
              invalid={Boolean(errors?.eventExpiryDays)}
              onChange={({ detail }) => onChange({ eventExpiryDays: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description={`Built-in strategies extract long-term memory records from the events of each session into its namespace. ${NAMESPACE_CONSTRAINT}`}
          >
            Long-term memory extraction strategies - <i>optional</i>
          </Header>
        }
      >
        <SpaceBetween size="l">
          <StrategyEditor
            rows={values.strategies}
            errors={errors?.strategies ?? null}
            onChange={(strategies) => onChange({ strategies })}
          />
          {keptStrategies.length > 0 && (
            <Alert type="info">
              This memory also has custom or episodic strategies, which this form cannot change:{' '}
              {keptStrategies.join(', ')}. Saving keeps them.
            </Alert>
          )}
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
