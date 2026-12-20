import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useApis, useHttpStages, useRestStages } from '../apigateway-queries';
import type { DomainKind } from './domain-names-types';

type QueryStatus = { isPending: boolean; isError: boolean };

function statusType(query: QueryStatus): 'loading' | 'error' | 'finished' {
  if (query.isPending) return 'loading';
  return query.isError ? 'error' : 'finished';
}

const API_PROTOCOLS: Record<DomainKind, string> = { http: 'HTTP', rest: 'REST' };

function ApiSelect({
  kind,
  apiId,
  invalid,
  onChange,
}: {
  kind: DomainKind;
  apiId: string | null;
  invalid: boolean;
  onChange: (apiId: string | null) => void;
}) {
  const apis = useApis();
  const options = (apis.data ?? [])
    .filter((api) => api.protocol === API_PROTOCOLS[kind])
    .map((api) => ({ value: api.id, label: api.name, description: api.id }));
  return (
    <Select
      selectedOption={options.find((option) => option.value === apiId) ?? null}
      options={options}
      placeholder={`Choose a ${API_PROTOCOLS[kind]} API`}
      ariaLabel="API"
      filteringType="auto"
      invalid={invalid}
      statusType={statusType(apis)}
      loadingText="Loading APIs"
      errorText="The APIs could not be loaded."
      empty={`No ${API_PROTOCOLS[kind]} APIs`}
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? null)}
    />
  );
}

interface StageSelectProps {
  apiId: string;
  stage: string | null;
  invalid: boolean;
  onChange: (stage: string | null) => void;
}

function StageOptions({
  names,
  query,
  stage,
  invalid,
  onChange,
}: Omit<StageSelectProps, 'apiId'> & { names: string[]; query: QueryStatus }) {
  const options = names.map((name) => ({ value: name, label: name }));
  return (
    <Select
      selectedOption={options.find((option) => option.value === stage) ?? null}
      options={options}
      placeholder="Choose a stage"
      ariaLabel="Stage"
      invalid={invalid}
      statusType={statusType(query)}
      loadingText="Loading stages"
      errorText="The stages could not be loaded."
      empty="No stages. Deploy the API first."
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? null)}
    />
  );
}

function HttpStageSelect({ apiId, ...props }: StageSelectProps) {
  const stages = useHttpStages(apiId);
  return (
    <StageOptions
      names={(stages.data ?? []).map((entry) => entry.name)}
      query={stages}
      {...props}
    />
  );
}

function RestStageSelect({ apiId, ...props }: StageSelectProps) {
  const stages = useRestStages(apiId);
  return (
    <StageOptions
      names={(stages.data ?? []).map((entry) => entry.name)}
      query={stages}
      {...props}
    />
  );
}

interface MappingTargetFieldsProps {
  kind: DomainKind;
  apiId: string | null;
  stage: string | null;
  apiError?: string;
  stageError?: string;
  onChange: (target: { apiId: string | null; stage: string | null }) => void;
}

/** The API of the domain's type and one of its stages, as one field each. */
export function MappingTargetFields({
  kind,
  apiId,
  stage,
  apiError,
  stageError,
  onChange,
}: MappingTargetFieldsProps) {
  const StageSelect = kind === 'http' ? HttpStageSelect : RestStageSelect;
  return (
    <SpaceBetween size="l">
      <FormField label="API" errorText={apiError}>
        <ApiSelect
          kind={kind}
          apiId={apiId}
          invalid={apiError !== undefined}
          onChange={(nextApiId) => onChange({ apiId: nextApiId, stage: null })}
        />
      </FormField>
      <FormField label="Stage" errorText={stageError}>
        {apiId ? (
          <StageSelect
            key={apiId}
            apiId={apiId}
            stage={stage}
            invalid={stageError !== undefined}
            onChange={(nextStage) => onChange({ apiId, stage: nextStage })}
          />
        ) : (
          <Select
            selectedOption={null}
            options={[]}
            disabled
            placeholder="Choose an API first"
            ariaLabel="Stage"
            onChange={() => undefined}
          />
        )}
      </FormField>
    </SpaceBetween>
  );
}
