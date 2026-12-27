import Alert from '@cloudscape-design/components/alert';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import {
  CHUNKING_FIELDS,
  CHUNKING_STRATEGIES,
  type ChunkingDraft,
  type ChunkingErrors,
  type ChunkingStrategy,
} from './chunking-form';

const LABEL = 'Chunking strategy';

interface ChunkingFieldsProps {
  value: ChunkingDraft;
  errors: ChunkingErrors | undefined;
  onChange: (value: ChunkingDraft) => void;
}

export function ChunkingFields({ value, errors, onChange }: ChunkingFieldsProps) {
  const fields = CHUNKING_FIELDS[value.strategy];
  return (
    <SpaceBetween size="m">
      <FormField
        label={LABEL}
        info={<InfoLink topic={LABEL} />}
        description="Chunking breaks down the text into smaller segments before embedding. The chunking strategy can't be modified after you create the data source."
      >
        <Select
          selectedOption={
            CHUNKING_STRATEGIES.find(({ value: strategy }) => strategy === value.strategy) ?? null
          }
          options={CHUNKING_STRATEGIES}
          triggerVariant="option"
          onChange={({ detail }) =>
            onChange({ ...value, strategy: detail.selectedOption.value as ChunkingStrategy })
          }
        />
      </FormField>
      {fields.map(({ id, label, description, constraintText }) => (
        <FormField
          key={id}
          label={label}
          description={description}
          constraintText={constraintText}
          errorText={errors?.[id]}
        >
          <Input
            type="number"
            inputMode="numeric"
            value={value.numbers[id]}
            onChange={({ detail }) =>
              onChange({ ...value, numbers: { ...value.numbers, [id]: detail.value } })
            }
          />
        </FormField>
      ))}
      {fields.length > 0 && (
        <Alert type="info" header="Maximum tokens for chunking strategy">
          For custom chunking, the maximum chunk size depends on the model.
          <ul>
            <li>Amazon Titan Text Embeddings: 8192</li>
            <li>Cohere Embed models: 512</li>
          </ul>
        </Alert>
      )}
    </SpaceBetween>
  );
}
