import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import { useState } from 'react';

import type { ApiSecurity, ApiType } from '../trigger-types';
import { ExistingApiFields, type ExistingApiDraft } from './ExistingApiFields';
import { isStageName, NewApiFields, type NewApiDraft } from './NewApiFields';
import type { SourceFormProps } from './source-form';
import { permissionNote, SourceFormFrame } from './SourceFormFrame';

const SECURITY_OPTIONS: (SelectProps.Option & { value: ApiSecurity })[] = [
  {
    value: 'OPEN',
    label: 'Open',
    description: 'Anyone who can reach the API can invoke the function.',
  },
  { value: 'AWS_IAM', label: 'IAM', description: 'Requests must be signed with IAM credentials.' },
  {
    value: 'API_KEY',
    label: 'API key',
    description: 'Requests must send a key. Lambda creates the key and a usage plan.',
  },
];

/** API keys and usage plans exist for REST APIs only. */
function securityOptionsOf(apiType: ApiType | undefined) {
  return SECURITY_OPTIONS.filter(({ value }) => value !== 'API_KEY' || apiType === 'REST');
}

export function ApiGatewaySourceForm({ functionDetail, onSubmit }: SourceFormProps) {
  const [intent, setIntent] = useState<'new' | 'existing'>('new');
  const [newApi, setNewApi] = useState<NewApiDraft>({
    type: 'HTTP',
    name: `${functionDetail.functionName}-API`,
    stage: 'default',
    cors: false,
    detailedMetrics: false,
  });
  const [existing, setExisting] = useState<ExistingApiDraft>({ api: null, stage: '' });
  const [security, setSecurity] = useState<ApiSecurity | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const securityOptions = securityOptionsOf(intent === 'new' ? newApi.type : existing.api?.type);
  const chosenSecurity = securityOptions.find(({ value }) => value === security);

  function submit(): void {
    setIsSubmitted(true);
    if (!chosenSecurity) return;
    const shared = { source: 'apigateway' as const, security: chosenSecurity.value };
    if (intent === 'existing') {
      if (!existing.api || !existing.stage) return;
      const api = { apiId: existing.api.id, stage: existing.stage };
      onSubmit({ kind: 'push', input: { ...shared, api } }, existing.api.name);
      return;
    }
    const name = newApi.name.trim();
    if (!name || !isStageName(newApi.stage)) return;
    // CORS is a setting of HTTP APIs, so a choice made before the type changed has no meaning
    const api = { newApi: { ...newApi, name, cors: newApi.type === 'HTTP' && newApi.cors } };
    onSubmit({ kind: 'push', input: { ...shared, api } }, name);
  }

  return (
    <SourceFormFrame note={permissionNote('Amazon API Gateway')} onSubmit={submit}>
      <Box variant="p">
        Add an API to your Lambda function to create an HTTP endpoint that invokes your function.
        API Gateway supports REST, HTTP, and WebSocket APIs.
      </Box>
      <FormField label="Intent" description="Use an existing api or have us create one for you.">
        <RadioGroup
          value={intent}
          items={[
            { value: 'new', label: 'Create a new API' },
            { value: 'existing', label: 'Use existing API' },
          ]}
          onChange={({ detail }) => setIntent(detail.value === 'new' ? 'new' : 'existing')}
        />
      </FormField>
      {intent === 'existing' && (
        <ExistingApiFields draft={existing} isSubmitted={isSubmitted} onChange={setExisting} />
      )}
      {intent === 'new' && (
        <NewApiFields
          draft={newApi}
          isSubmitted={isSubmitted}
          onChange={(changes) => setNewApi((current) => ({ ...current, ...changes }))}
        />
      )}
      <FormField
        label="Security"
        description="Configure the security mechanism for your API endpoint."
        errorText={isSubmitted && !chosenSecurity ? 'Choose a security mechanism.' : undefined}
      >
        <Select
          selectedOption={chosenSecurity ?? null}
          options={securityOptions}
          placeholder="Choose a security mechanism"
          ariaLabel="Security"
          onChange={({ detail }) => setSecurity(detail.selectedOption.value as ApiSecurity)}
        />
      </FormField>
    </SourceFormFrame>
  );
}
