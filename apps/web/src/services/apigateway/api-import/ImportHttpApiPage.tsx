import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import { useFormFlash } from '../../../shell/use-form-flash';
import { useImportHttpApi } from './api-import-queries';
import { DefinitionField } from './DefinitionField';
import { validateHttpDefinition } from './import-model';
import { importWarningsNotification } from './import-warnings';

/** Built without a capture: the Reimport page's layout, creating a new HTTP API. */
export function ImportHttpApiPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const flash = useFormFlash('apigateway-api-import-import-http-api-page');
  const importApi = useImportHttpApi();
  const [definition, setDefinition] = useState('');
  const [failOnWarnings, setFailOnWarnings] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const definitionError = hasSubmitted ? validateHttpDefinition(definition) : undefined;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (validateHttpDefinition(definition)) return;
    importApi.mutate(
      { body: definition, failOnWarnings },
      {
        onSuccess: ({ api, warnings }) => {
          flash.reportSuccess(`Successfully imported API ${api.name} (${api.id}).`);
          const warningsNotification = importWarningsNotification(warnings);
          if (warningsNotification) notify(warningsNotification);
          navigate(apigatewayPaths.httpRoutes(api.id));
        },
        onError: (error) => flash.reportFailure(error, 'Failed to import the API'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Import HTTP API</Header>}
        actions={
          <FormActions
            submitLabel="Import API"
            isSubmitting={importApi.isPending}
            onCancel={() => navigate(apigatewayPaths.createApi)}
          />
        }
      >
        <Container
          header={
            <Header
              variant="h2"
              description="Paste an OpenAPI 3 definition to create an HTTP API with its routes and integrations. The definition's title becomes the API name."
            >
              Import an OpenAPI 3 definition
            </Header>
          }
        >
          <SpaceBetween size="s">
            <DefinitionField
              value={definition}
              onChange={setDefinition}
              ariaLabel="OpenAPI 3 definition"
              accept=".json,application/json"
              fileButtonText="Select an OpenAPI 3 definition file"
              errorText={definitionError}
              isJsonOnly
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
              JSON only: the emulator cannot import YAML for HTTP APIs. Without Fail on warnings,
              routes and integrations the emulator cannot create are skipped and listed after the
              import.
            </Box>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}
