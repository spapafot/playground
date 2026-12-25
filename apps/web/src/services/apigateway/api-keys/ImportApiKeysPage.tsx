import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FileInput from '@cloudscape-design/components/file-input';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import { useFormFlash } from '../../../shell/use-form-flash';
import { useImportApiKeys } from './api-keys-queries';

const CSV_ROWS = 10;
const CSV_EXAMPLE = 'name,key,description,enabled\npartner,<20 to 128 characters>,Partner app,true';

function countLabel(count: number): string {
  return count === 1 ? '1 API key' : `${count} API keys`;
}

/** Built without a capture: the console's Import API keys, from its CSV format. */
export function ImportApiKeysPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const flash = useFormFlash('apigateway-api-keys-import-api-keys-page');
  const importKeys = useImportApiKeys();
  const [files, setFiles] = useState<File[]>([]);
  const [csv, setCsv] = useState('');
  const [failOnWarnings, setFailOnWarnings] = useState(false);
  const [fileError, setFileError] = useState<string>();
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const csvError = hasSubmitted && !csv.trim() ? 'Enter the API keys as CSV.' : undefined;

  async function readFile(file: File): Promise<void> {
    try {
      setCsv(await file.text());
      setFileError(undefined);
    } catch {
      setFileError(`The file ${file.name} could not be read.`);
    }
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!csv.trim()) return;
    importKeys.mutate(
      { csv, failOnWarnings },
      {
        onSuccess: ({ ids, warnings }) => {
          flash.reportSuccess(`Successfully imported ${countLabel(ids.length)}.`);
          if (warnings.length > 0) {
            notify({
              type: 'warning',
              header: 'The keys were imported with warnings',
              content: warnings.join(' '),
            });
          }
          navigate(apigatewayPaths.apiKeys);
        },
        onError: (error) => flash.reportFailure(error, 'Failed to import the API keys'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Import API keys</Header>}
        actions={
          <FormActions
            submitLabel="Import API keys"
            isSubmitting={importKeys.isPending}
            onCancel={() => navigate(apigatewayPaths.apiKeys)}
          />
        }
      >
        <Container
          header={
            <Header
              variant="h2"
              description="One key per row. The header row names the columns: name and key are required, description, enabled and usageplanIds are optional."
            >
              API keys
            </Header>
          }
        >
          <SpaceBetween size="l">
            <FileInput
              value={files}
              accept=".csv,text/csv"
              onChange={({ detail }) => {
                setFiles(detail.value);
                const [file] = detail.value;
                if (file) void readFile(file);
              }}
            >
              Choose a CSV file
            </FileInput>
            {fileError && <Box color="text-status-error">{fileError}</Box>}
            <FormField label="CSV" errorText={csvError}>
              <Textarea
                value={csv}
                rows={CSV_ROWS}
                placeholder={CSV_EXAMPLE}
                ariaLabel="CSV"
                onChange={({ detail }) => setCsv(detail.value)}
              />
            </FormField>
            <Toggle
              checked={failOnWarnings}
              onChange={({ detail }) => setFailOnWarnings(detail.checked)}
            >
              Fail on warnings
            </Toggle>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}
