import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useApis, useRestStages } from '../apigateway-queries';

type QueryStatus = { isPending: boolean; isError: boolean };

function statusType(query: QueryStatus): 'loading' | 'error' | 'finished' {
  if (query.isPending) return 'loading';
  return query.isError ? 'error' : 'finished';
}

/** The account's REST APIs, which are the only APIs usage plans take. */
export function RestApiSelect({
  apiId,
  onChange,
}: {
  apiId: string | null;
  onChange: (apiId: string | null) => void;
}) {
  const apis = useApis();
  const options = (apis.data ?? [])
    .filter((api) => api.protocol === 'REST')
    .map((api) => ({ value: api.id, label: api.name, description: api.id }));
  return (
    <Select
      selectedOption={options.find((option) => option.value === apiId) ?? null}
      options={options}
      placeholder="Choose a REST API"
      ariaLabel="API"
      filteringType="auto"
      statusType={statusType(apis)}
      loadingText="Loading APIs"
      errorText="The APIs could not be loaded."
      empty="No REST APIs"
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? null)}
    />
  );
}

interface StageSelectProps {
  stage: string | null;
  onChange: (stage: string | null) => void;
}

function LoadedStageSelect({ apiId, stage, onChange }: StageSelectProps & { apiId: string }) {
  const stages = useRestStages(apiId);
  const options = (stages.data ?? []).map((entry) => ({ value: entry.name, label: entry.name }));
  return (
    <Select
      selectedOption={options.find((option) => option.value === stage) ?? null}
      options={options}
      placeholder="Choose a stage"
      ariaLabel="Stage"
      statusType={statusType(stages)}
      loadingText="Loading stages"
      errorText="The stages could not be loaded."
      empty="No stages. Deploy the API first."
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? null)}
    />
  );
}

/** The stages of one REST API; without an API it stays disabled. */
export function RestStageSelect({ apiId, ...props }: StageSelectProps & { apiId: string | null }) {
  if (apiId) return <LoadedStageSelect key={apiId} apiId={apiId} {...props} />;
  return (
    <Select
      selectedOption={null}
      options={[]}
      disabled
      placeholder="Choose an API first"
      ariaLabel="Stage"
      onChange={() => undefined}
    />
  );
}

interface ApiStageFieldsProps {
  apiId: string | null;
  stage: string | null;
  apiError?: string;
  stageError?: string;
  onChange: (apiStage: { apiId: string | null; stage: string | null }) => void;
}

/** A REST API and one of its stages, as one field each. */
export function ApiStageFields({
  apiId,
  stage,
  apiError,
  stageError,
  onChange,
}: ApiStageFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="API" errorText={apiError}>
        <RestApiSelect
          apiId={apiId}
          onChange={(nextApiId) => onChange({ apiId: nextApiId, stage: null })}
        />
      </FormField>
      <FormField label="Stage" errorText={stageError}>
        <RestStageSelect
          apiId={apiId}
          stage={stage}
          onChange={(nextStage) => onChange({ apiId, stage: nextStage })}
        />
      </FormField>
    </SpaceBetween>
  );
}
