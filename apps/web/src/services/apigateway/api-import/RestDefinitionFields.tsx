import Box from '@cloudscape-design/components/box';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

import { DefinitionField } from './DefinitionField';
import { EXAMPLE_REST_API_DEFINITION } from './import-model';

interface RestDefinitionFieldsProps {
  isExample: boolean;
  definition: string;
  failOnWarnings: boolean;
  definitionError?: string;
  onChange: (changes: { definition?: string; failOnWarnings?: boolean }) => void;
}

/** The definition part of Create REST API for the "Import API" and "Example API" tiles. */
export function RestDefinitionFields({
  isExample,
  definition,
  failOnWarnings,
  definitionError,
  onChange,
}: RestDefinitionFieldsProps) {
  if (isExample) {
    return (
      <SpaceBetween size="s">
        <Header
          variant="h3"
          description="Playground's example REST API. Its methods answer from mock integrations, so it works without a backend."
        >
          Example API definition
        </Header>
        <DefinitionField
          value={EXAMPLE_REST_API_DEFINITION}
          onChange={() => undefined}
          ariaLabel="Example API definition"
          accept=".json"
          fileButtonText=""
          isJsonOnly
          readOnly
        />
      </SpaceBetween>
    );
  }
  return (
    <SpaceBetween size="s">
      <Header
        variant="h3"
        description="An OpenAPI 2 (Swagger) or OpenAPI 3 definition, as JSON or YAML. Its title becomes the API name."
      >
        API definition
      </Header>
      <DefinitionField
        value={definition}
        onChange={(value) => onChange({ definition: value })}
        ariaLabel="API definition"
        accept=".json,.yaml,.yml,application/json"
        fileButtonText="Choose file"
        errorText={definitionError}
        isJsonOnly={false}
      />
      <Box float="right" padding={{ top: 's' }}>
        <Toggle
          checked={failOnWarnings}
          onChange={({ detail }) => onChange({ failOnWarnings: detail.checked })}
        >
          Fail on warnings
        </Toggle>
      </Box>
    </SpaceBetween>
  );
}
