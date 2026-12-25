import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FileInput from '@cloudscape-design/components/file-input';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { JsonEditor } from '../../../components/JsonEditor';
import { useNotifications } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import { useReimportApi } from '../apigateway-queries';
import { useFormFlash } from '../../../shell/use-form-flash';
import { HttpApiLayout } from './HttpApiLayout';

const EDITOR_HEIGHT_PX = 360;

/** The emulator reads JSON only: YAML answers 400 "Unable to determine OAS version". */
export function validateDefinition(definition: string): string | undefined {
  if (definition.trim() === '') return 'Enter an OpenAPI 3 definition.';
  try {
    JSON.parse(definition);
    return undefined;
  } catch {
    return 'Enter the definition as JSON. The emulator cannot reimport YAML.';
  }
}

function ReimportForm({ apiId }: { apiId: string }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const flash = useFormFlash('apigateway-http-api-reimport-form');
  const reimport = useReimportApi(apiId);
  const [files, setFiles] = useState<File[]>([]);
  const [definition, setDefinition] = useState('');
  const [failOnWarnings, setFailOnWarnings] = useState(false);
  const [fileError, setFileError] = useState<string>();
  const [showsErrors, setShowsErrors] = useState(false);
  const definitionError = showsErrors ? validateDefinition(definition) : undefined;

  async function readFile(file: File): Promise<void> {
    try {
      setDefinition(await file.text());
      setFileError(undefined);
    } catch {
      setFileError(`The file ${file.name} could not be read.`);
    }
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowsErrors(true);
    if (validateDefinition(definition)) return;
    reimport.mutate(
      { body: definition, failOnWarnings },
      {
        onSuccess: ({ api, warnings }) => {
          flash.reportSuccess(`Successfully reimported API ${api.name} (${api.id}).`);
          if (warnings.length > 0) {
            notify({
              type: 'warning',
              header: 'The definition was imported with warnings',
              content: (
                <ul>
                  {warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              ),
            });
          }
          navigate(apigatewayPaths.httpRoutes(apiId));
        },
        onError: (error) => flash.reportFailure(error, 'Failed to reimport the API'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        actions={
          <Button variant="primary" loading={reimport.isPending}>
            Replace API
          </Button>
        }
      >
        <Container
          header={
            <Header
              variant="h2"
              info={<InfoLink topic="Reimport an OpenAPI 3 definition" />}
              description="Paste an OpenAPI 3 definition in the field below to replace this API and populate it with the resources and methods from your OpenAPI 3 definition. You can also reimport your OpenAPI 3 definition through the AWS CLI and SDKs"
            >
              Reimport an OpenAPI 3 definition
            </Header>
          }
        >
          <SpaceBetween size="s">
            <Box textAlign="center">
              <FileInput
                value={files}
                accept=".json,application/json"
                onChange={({ detail }) => {
                  setFiles(detail.value);
                  const [file] = detail.value;
                  if (file) void readFile(file);
                }}
              >
                Select an OpenAPI 3 definition file
              </FileInput>
              {fileError && <Box color="text-status-error">{fileError}</Box>}
            </Box>
            <Box textAlign="center">Write or paste your code in the editor</Box>
            <JsonEditor
              value={definition}
              ariaLabel="OpenAPI 3 definition"
              height={EDITOR_HEIGHT_PX}
              errorText={definitionError}
              onChange={setDefinition}
            />
            <Box float="right">
              <Toggle
                checked={failOnWarnings}
                onChange={({ detail }) => setFailOnWarnings(detail.checked)}
              >
                Fail on warnings
              </Toggle>
            </Box>
            <Box variant="small" display="block" padding={{ top: 'l' }}>
              JSON only: the emulator cannot reimport YAML. Reimport replaces the routes and
              integrations of the API, takes its name from the definition and clears its description
              and CORS configuration. Stages stay; stages with automatic deployment are deployed
              again.
            </Box>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

/** Captured; the console's JSON/YAML switch is left out because the emulator reads JSON only. */
export function ReimportApiPage() {
  const apiId = useParams().apiId ?? '';
  return (
    <HttpApiLayout apiId={apiId} title="Reimport API">
      {() => <ReimportForm apiId={apiId} />}
    </HttpApiLayout>
  );
}
