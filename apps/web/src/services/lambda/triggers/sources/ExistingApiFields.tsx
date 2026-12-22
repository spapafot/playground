import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useApiOptions } from '../triggers-api';
import type { ApiOption, ApiType } from '../trigger-types';

const API_TYPE_LABELS: Record<ApiType, string> = {
  HTTP: 'HTTP API',
  WEBSOCKET: 'WebSocket API',
  REST: 'REST API',
};

export interface ExistingApiDraft {
  api: ApiOption | null;
  stage: string;
}

function toOption({ id, name, type }: ApiOption): SelectProps.Option {
  return { value: id, label: name, description: `${API_TYPE_LABELS[type]} - ${id}` };
}

interface ExistingApiFieldsProps {
  draft: ExistingApiDraft;
  isSubmitted: boolean;
  onChange: (draft: ExistingApiDraft) => void;
}

export function ExistingApiFields({ draft, isSubmitted, onChange }: ExistingApiFieldsProps) {
  const apis = useApiOptions();
  const stages = draft.api?.stages ?? [];
  const stageError =
    stages.length === 0
      ? 'This API has no stage. Create one in API Gateway first.'
      : 'Choose a stage.';

  function chooseApi(apiId: string | undefined): void {
    const api = apis.data?.find(({ id }) => id === apiId) ?? null;
    onChange({ api, stage: api?.stages[0] ?? '' });
  }

  return (
    <SpaceBetween size="l">
      <FormField
        label="Existing API"
        errorText={isSubmitted && !draft.api ? 'Choose an API.' : undefined}
      >
        <Select
          selectedOption={draft.api && toOption(draft.api)}
          options={(apis.data ?? []).map(toOption)}
          placeholder="Choose an API"
          filteringType="auto"
          statusType={apis.isPending ? 'loading' : apis.isError ? 'error' : 'finished'}
          loadingText="Loading APIs"
          errorText={`The APIs couldn't be loaded: ${apis.error?.message}`}
          empty="No APIs"
          ariaLabel="Existing API"
          onChange={({ detail }) => chooseApi(detail.selectedOption.value)}
        />
      </FormField>
      <FormField
        label="Deployment stage"
        description="Lambda adds the trigger to the API and deploys it to this stage."
        errorText={isSubmitted && draft.api && !draft.stage ? stageError : undefined}
      >
        <Select
          selectedOption={draft.stage ? { value: draft.stage } : null}
          options={stages.map((value) => ({ value }))}
          placeholder="Choose a stage"
          empty="No stages"
          ariaLabel="Deployment stage"
          onChange={({ detail }) =>
            onChange({ ...draft, stage: detail.selectedOption.value ?? '' })
          }
        />
      </FormField>
    </SpaceBetween>
  );
}
