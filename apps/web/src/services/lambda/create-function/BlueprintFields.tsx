import Alert from '@cloudscape-design/components/alert';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { JsonBlock } from '../../../components/JsonBlock';
import { isPythonRuntime } from '../lambda-format';
import { triggerSourceLabel } from '../triggers/trigger-source-options';
import { useBlueprints } from './blueprints-api';

interface BlueprintFieldsProps {
  blueprintId: string;
  runtime: string;
  errorText?: string;
  onChange: (blueprintId: string) => void;
}

/** "Blueprint name" with the code it deploys for the chosen runtime. */
export function BlueprintFields({
  blueprintId,
  runtime,
  errorText,
  onChange,
}: BlueprintFieldsProps) {
  const query = useBlueprints();
  const blueprints = query.data ?? [];
  const selected = blueprints.find((blueprint) => blueprint.id === blueprintId);
  const options = blueprints.map(({ id, name, description }) => ({
    value: id,
    label: name,
    description,
  }));
  return (
    <SpaceBetween size="l">
      <FormField
        label="Blueprint name"
        description="Each blueprint has sample code for Node.js and Python, written for Playground."
        errorText={errorText}
      >
        <Select
          selectedOption={options.find((option) => option.value === blueprintId) ?? null}
          options={options}
          placeholder="Choose a blueprint"
          filteringType="auto"
          empty="No blueprints"
          statusType={query.isPending ? 'loading' : query.isError ? 'error' : 'finished'}
          loadingText="Loading blueprints"
          errorText="Blueprints couldn't be loaded"
          ariaLabel="Blueprint name"
          onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
        />
      </FormField>
      {selected?.triggerSource && (
        <Alert type="info">
          This blueprint handles the events of {triggerSourceLabel(selected.triggerSource)}. Choose
          &quot;Add trigger&quot; on the function&apos;s page after you create it.
        </Alert>
      )}
      {selected && (
        <FormField
          label="Lambda function code"
          description="You can change the code after you create the function."
          stretch
        >
          <JsonBlock
            label="Lambda function code"
            text={isPythonRuntime(runtime) ? selected.python : selected.node}
            showCopyButton
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
