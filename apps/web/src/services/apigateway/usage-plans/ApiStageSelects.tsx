import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useApis, useRestStages } from '../apigateway-queries';
import type { ApiProtocol } from '../apigateway-types';
import { useWebSocketStages } from '../websocket-api/websocket-queries';

type QueryStatus = { isPending: boolean; isError: boolean };

/** Usage plans take REST API stages and WebSocket API stages, whose $connect can need a key. */
const USAGE_PLAN_PROTOCOLS: readonly ApiProtocol[] = ['REST', 'WEBSOCKET'];
const REST_PROTOCOLS: readonly ApiProtocol[] = ['REST'];
const PROTOCOL_LABELS: Partial<Record<ApiProtocol, string>> = {
  REST: 'REST API',
  WEBSOCKET: 'WebSocket API',
};

function statusType(query: QueryStatus): 'loading' | 'error' | 'finished' {
  if (query.isPending) return 'loading';
  return query.isError ? 'error' : 'finished';
}

interface ApiSelectProps {
  apiId: string | null;
  onChange: (apiId: string | null) => void;
}

function ApiSelect({
  apiId,
  onChange,
  protocols,
}: ApiSelectProps & { protocols: readonly ApiProtocol[] }) {
  const apis = useApis();
  const showsProtocol = protocols.length > 1;
  const options = (apis.data ?? [])
    .filter((api) => protocols.includes(api.protocol))
    .map((api) => ({
      value: api.id,
      label: api.name,
      description: showsProtocol ? `${PROTOCOL_LABELS[api.protocol] ?? ''} ${api.id}` : api.id,
    }));
  return (
    <Select
      selectedOption={options.find((option) => option.value === apiId) ?? null}
      options={options}
      placeholder={showsProtocol ? 'Choose an API' : 'Choose a REST API'}
      ariaLabel="API"
      filteringType="auto"
      statusType={statusType(apis)}
      loadingText="Loading APIs"
      errorText="The APIs could not be loaded."
      empty={showsProtocol ? 'No REST or WebSocket APIs' : 'No REST APIs'}
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? null)}
    />
  );
}

/** The account's REST APIs. */
export function RestApiSelect(props: ApiSelectProps) {
  return <ApiSelect {...props} protocols={REST_PROTOCOLS} />;
}

/** The account's REST and WebSocket APIs, the ones a usage plan takes. */
export function UsagePlanApiSelect(props: ApiSelectProps) {
  return <ApiSelect {...props} protocols={USAGE_PLAN_PROTOCOLS} />;
}

interface StageSelectProps {
  stage: string | null;
  onChange: (stage: string | null) => void;
}

function StageOptionsSelect({
  stages,
  stage,
  onChange,
}: StageSelectProps & { stages: QueryStatus & { data?: { name: string }[] } }) {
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

function RestStageOptions({ apiId, ...props }: StageSelectProps & { apiId: string }) {
  return <StageOptionsSelect stages={useRestStages(apiId)} {...props} />;
}

function WebSocketStageOptions({ apiId, ...props }: StageSelectProps & { apiId: string }) {
  return <StageOptionsSelect stages={useWebSocketStages(apiId)} {...props} />;
}

function NoApiStageSelect() {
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

/** The stages of one REST API; without an API it stays disabled. */
export function RestStageSelect({ apiId, ...props }: StageSelectProps & { apiId: string | null }) {
  if (apiId) return <RestStageOptions key={apiId} apiId={apiId} {...props} />;
  return <NoApiStageSelect />;
}

/** The stages of one REST or WebSocket API, read with the API's own kind of stages. */
export function UsagePlanStageSelect({
  apiId,
  ...props
}: StageSelectProps & { apiId: string | null }) {
  const apis = useApis();
  if (!apiId) return <NoApiStageSelect />;
  const protocol = apis.data?.find((api) => api.id === apiId)?.protocol;
  if (protocol === 'WEBSOCKET') {
    return <WebSocketStageOptions key={apiId} apiId={apiId} {...props} />;
  }
  return <RestStageOptions key={apiId} apiId={apiId} {...props} />;
}

interface ApiStageFieldsProps {
  apiId: string | null;
  stage: string | null;
  apiError?: string;
  stageError?: string;
  /** Usage plans also take WebSocket APIs; other callers want REST APIs only. */
  includeWebSocketApis?: boolean;
  onChange: (apiStage: { apiId: string | null; stage: string | null }) => void;
}

/** An API and one of its stages, as one field each. */
export function ApiStageFields({
  apiId,
  stage,
  apiError,
  stageError,
  includeWebSocketApis = false,
  onChange,
}: ApiStageFieldsProps) {
  const ApiField = includeWebSocketApis ? UsagePlanApiSelect : RestApiSelect;
  const StageField = includeWebSocketApis ? UsagePlanStageSelect : RestStageSelect;
  return (
    <SpaceBetween size="l">
      <FormField label="API" errorText={apiError}>
        <ApiField
          apiId={apiId}
          onChange={(nextApiId) => onChange({ apiId: nextApiId, stage: null })}
        />
      </FormField>
      <FormField label="Stage" errorText={stageError}>
        <StageField
          apiId={apiId}
          stage={stage}
          onChange={(nextStage) => onChange({ apiId, stage: nextStage })}
        />
      </FormField>
    </SpaceBetween>
  );
}
