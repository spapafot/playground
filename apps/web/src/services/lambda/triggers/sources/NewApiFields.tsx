import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import type { ApiType, NewApi } from '../trigger-types';

const STAGE_NAME_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const API_TYPE_ITEMS = [
  {
    value: 'HTTP',
    label: 'HTTP API',
    description:
      'Build low-latency and cost-effective REST APIs with built-in features such as OIDC and OAuth2, and native CORS support.',
  },
  {
    value: 'WEBSOCKET',
    label: 'WebSocket API',
    description:
      'Build a WebSocket API using persistent connections for real-time use cases such as chat applications or dashboards.',
  },
  {
    value: 'REST',
    label: 'REST API',
    description:
      'Develop a REST API where you gain complete control over the request and response along with API management capabilities.',
  },
];

export type NewApiDraft = NewApi;

export function isStageName(stage: string): boolean {
  return STAGE_NAME_PATTERN.test(stage);
}

interface NewApiFieldsProps {
  draft: NewApiDraft;
  isSubmitted: boolean;
  onChange: (changes: Partial<NewApiDraft>) => void;
}

export function NewApiFields({ draft, isSubmitted, onChange }: NewApiFieldsProps) {
  const nameError = isSubmitted && !draft.name.trim() ? 'Enter a name.' : undefined;
  const stageError =
    isSubmitted && !isStageName(draft.stage)
      ? 'Use letters, digits, hyphens and underscores.'
      : undefined;

  return (
    <SpaceBetween size="l">
      <FormField label="API type" stretch>
        <Tiles
          value={draft.type}
          items={API_TYPE_ITEMS}
          onChange={({ detail }) => onChange({ type: detail.value as ApiType })}
        />
      </FormField>
      <ExpandableSection headerText="Additional settings">
        <SpaceBetween size="l">
          <FormField
            label="API name"
            description="Choose a name for your API. API names don't need to be unique."
            errorText={nameError}
          >
            <Input
              value={draft.name}
              ariaLabel="API name"
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
          <FormField
            label="Deployment stage"
            description="Select the API stage where Lambda adds the trigger."
            errorText={stageError}
          >
            <Input
              value={draft.stage}
              ariaLabel="Deployment stage"
              onChange={({ detail }) => onChange({ stage: detail.value.trim() })}
            />
          </FormField>
          {draft.type === 'HTTP' && (
            <Checkbox
              checked={draft.cors}
              description="CORS is required to call your API from a webpage that isn't hosted on the same domain. This option enables cross-origin resource sharing (CORS) from any domain by adding the Access-Control-Allow-Origin header to all responses."
              onChange={({ detail }) => onChange({ cors: detail.checked })}
            >
              Cross-origin resource sharing (CORS)
            </Checkbox>
          )}
          <Checkbox
            checked={draft.detailedMetrics}
            description="Record usage metrics for API routes."
            onChange={({ detail }) => onChange({ detailedMetrics: detail.checked })}
          >
            Enable detailed metrics
          </Checkbox>
        </SpaceBetween>
      </ExpandableSection>
    </SpaceBetween>
  );
}
