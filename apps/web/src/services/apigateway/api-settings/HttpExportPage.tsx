import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { useHttpStages } from '../apigateway-queries';
import { HttpApiLayout } from '../http-api/HttpApiLayout';
import { useFormFlash } from '../../../shell/use-form-flash';
import { useExportHttpApi } from './api-settings-queries';
import { downloadTextFile } from '../../../utils/download-text-file';

type OutputType = 'JSON' | 'YAML';

/** The Source value of the latest changes; stage names cannot start with "#". */
const LATEST_CHANGES = '#latest';
const EXTENSIONS_DOCUMENTATION_URL =
  'https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-extensions.html';
const MIME_TYPES: Record<OutputType, string> = {
  JSON: 'application/json',
  YAML: 'application/yaml',
};

function exportFileName(apiName: string, source: string, outputType: OutputType): string {
  const sourceName = source === LATEST_CHANGES ? 'latest' : source.replace('$', '');
  return `${apiName}-${sourceName}-oas30.${outputType.toLowerCase()}`;
}

function ExportForm({ apiId, apiName }: { apiId: string; apiName: string }) {
  const flash = useFormFlash('apigateway-api-settings-export-form');
  const stages = useHttpStages(apiId);
  const exportApi = useExportHttpApi(apiId);
  const [source, setSource] = useState<string | null>(null);
  const [includeExtensions, setIncludeExtensions] = useState(true);
  const [outputType, setOutputType] = useState<OutputType>('JSON');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const options = [
    { value: LATEST_CHANGES, label: 'Latest changes', description: 'Routes and integrations now' },
    ...(stages.data ?? []).map((stage) => ({
      value: stage.name,
      label: stage.name,
      description: 'The deployed configuration of this stage',
    })),
  ];

  function download(): void {
    setHasSubmitted(true);
    if (source === null) return;
    exportApi.mutate(
      { outputType, stageName: source === LATEST_CHANGES ? null : source, includeExtensions },
      {
        onSuccess: (definition) =>
          downloadTextFile(
            exportFileName(apiName, source, outputType),
            definition,
            MIME_TYPES[outputType],
          ),
        onError: (error) => flash.reportFailure(error, 'Failed to export the API'),
      },
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Export" />}
          description="Download an OpenAPI 3 definition of your latest changes or a stage's configuration."
        >
          Export an OpenAPI 3 definition
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Source"
          errorText={hasSubmitted && source === null ? 'Choose what to export.' : undefined}
        >
          <Select
            selectedOption={options.find((option) => option.value === source) ?? null}
            options={options}
            placeholder="Export..."
            ariaLabel="Source"
            statusType={stages.isPending ? 'loading' : 'finished'}
            loadingText="Loading stages"
            onChange={({ detail }) => setSource(detail.selectedOption.value ?? null)}
          />
        </FormField>
        <FormField
          label="Extensions"
          info={
            <Link variant="info" href={EXTENSIONS_DOCUMENTATION_URL} external>
              Learn more
            </Link>
          }
        >
          <Toggle
            checked={includeExtensions}
            onChange={({ detail }) => setIncludeExtensions(detail.checked)}
          >
            Include API Gateway extensions
          </Toggle>
        </FormField>
        <FormField label="Output format">
          <RadioGroup
            value={outputType}
            ariaLabel="Output format"
            items={[
              { value: 'JSON', label: 'JSON' },
              { value: 'YAML', label: 'YAML' },
            ]}
            onChange={({ detail }) => setOutputType(detail.value as OutputType)}
          />
        </FormField>
        <Button variant="primary" loading={exportApi.isPending} onClick={download}>
          Download
        </Button>
      </SpaceBetween>
    </Container>
  );
}

/** Captured: the console's Export page, without header actions. */
export function HttpExportPage() {
  const apiId = useParams().apiId ?? '';
  return (
    <HttpApiLayout apiId={apiId} title="Export" hasHeaderActions={false}>
      {(api) => <ExportForm apiId={apiId} apiName={api?.name ?? apiId} />}
    </HttpApiLayout>
  );
}
