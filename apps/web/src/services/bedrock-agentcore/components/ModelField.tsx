import Autosuggest from '@cloudscape-design/components/autosuggest';
import FormField from '@cloudscape-design/components/form-field';

import { useModelOptions } from './model-options';

interface ModelFieldProps {
  value: string;
  onChange: (modelId: string) => void;
  errorText?: string | false;
  description?: string;
}

/** A model of Amazon Bedrock, chosen from the list or entered by its ID. */
export function ModelField({ value, onChange, errorText, description }: ModelFieldProps) {
  const { data, isPending, error } = useModelOptions();
  return (
    <FormField
      label="Model"
      description={description ?? 'A model of Amazon Bedrock.'}
      errorText={errorText}
    >
      <Autosuggest
        value={value}
        placeholder="Choose or enter a model ID"
        enteredTextLabel={(text) => `Use "${text}"`}
        options={[
          {
            label: 'Foundation models',
            options: (data?.models ?? []).map(({ modelId, modelName, providerName }) => ({
              value: modelId,
              description: `${providerName} - ${modelName}`,
            })),
          },
          {
            label: 'Inference profiles',
            options: (data?.profiles ?? []).map(({ id, name }) => ({
              value: id,
              description: name,
            })),
          },
        ]}
        statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
        loadingText="Loading models"
        errorText="The models could not be loaded. Enter a model ID."
        empty="No models"
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}
