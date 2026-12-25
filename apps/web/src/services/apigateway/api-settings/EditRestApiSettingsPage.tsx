import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { apigatewayPaths } from '../apigateway-paths';
import { useRestApi } from '../apigateway-queries';
import type { RestApiDetail } from '../apigateway-types';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  hasApiSettingsErrors,
  MAX_COMPRESSION_SIZE,
  restApiSettingsChanges,
  restApiSettingsValues,
  type RestApiSettingsValues,
  validateRestApiSettings,
} from './api-settings-form-model';
import { useUpdateRestApiSettings } from './api-settings-queries';
import { ApiSettingsFields } from './ApiSettingsFields';

const API_KEY_SOURCE_OPTIONS = [
  { value: 'HEADER', label: 'Header', description: 'Callers send the key in X-API-Key.' },
  { value: 'AUTHORIZER', label: 'Authorizer', description: 'A Lambda authorizer returns the key.' },
];

interface SectionProps {
  values: RestApiSettingsValues;
  errors: ReturnType<typeof validateRestApiSettings> | null;
  onChange: (changes: Partial<RestApiSettingsValues>) => void;
}

function CompressionFields({ values, errors, onChange }: SectionProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="API key source"
        description="Where API Gateway reads the API key of a call that needs one."
      >
        <Select
          selectedOption={
            API_KEY_SOURCE_OPTIONS.find((option) => option.value === values.apiKeySource) ?? null
          }
          options={API_KEY_SOURCE_OPTIONS}
          ariaLabel="API key source"
          onChange={({ detail }) =>
            onChange({
              apiKeySource: detail.selectedOption.value === 'AUTHORIZER' ? 'AUTHORIZER' : 'HEADER',
            })
          }
        />
      </FormField>
      <FormField
        label="Content encoding"
        description="Compresses answers for callers that send Accept-Encoding."
      >
        <Toggle
          checked={values.compressionEnabled}
          onChange={({ detail }) => onChange({ compressionEnabled: detail.checked })}
        >
          Turn on
        </Toggle>
      </FormField>
      {values.compressionEnabled && (
        <FormField
          label="Minimum body size"
          description={`In bytes, from 0 to ${MAX_COMPRESSION_SIZE}. Smaller answers are sent as they are.`}
          errorText={errors?.minimumCompressionSize}
        >
          <Input
            value={values.minimumCompressionSize}
            type="number"
            inputMode="numeric"
            ariaLabel="Minimum body size"
            onChange={({ detail }) => onChange({ minimumCompressionSize: detail.value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

function BinaryMediaTypes({ values, errors, onChange }: SectionProps) {
  const rows = values.binaryMediaTypes;
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Bodies of these types pass through as binary data, for example image/png or */*."
        >
          Binary media types
        </Header>
      }
    >
      <AttributeEditor
        items={rows}
        addButtonText="Add binary media type"
        removeButtonText="Remove"
        empty="No binary media types"
        onAddButtonClick={() => onChange({ binaryMediaTypes: [...rows, ''] })}
        onRemoveButtonClick={({ detail }) =>
          onChange({ binaryMediaTypes: rows.filter((_row, index) => index !== detail.itemIndex) })
        }
        definition={[
          {
            label: 'Media type',
            errorText: (_row, index) => errors?.binaryMediaTypes[index],
            control: (row, index) => (
              <Input
                value={row}
                placeholder="image/png"
                ariaLabel={`Media type ${index + 1}`}
                onChange={({ detail }) =>
                  onChange({
                    binaryMediaTypes: rows.map((current, rowIndex) =>
                      rowIndex === index ? detail.value : current,
                    ),
                  })
                }
              />
            ),
          },
        ]}
      />
    </Container>
  );
}

/** `api` is as it was when the form was opened. */
function EditRestApiSettingsForm({ api }: { api: RestApiDetail }) {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-api-settings-edit-rest-api-settings-form');
  const update = useUpdateRestApiSettings(api.id);
  const [values, setValues] = useState<RestApiSettingsValues>(() => restApiSettingsValues(api));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateRestApiSettings(values);
  const shownErrors = hasSubmitted ? errors : null;
  const settingsHref = apigatewayPaths.restSettings(api.id);

  function change(changes: Partial<RestApiSettingsValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasApiSettingsErrors(errors)) return;
    const changes = restApiSettingsChanges(api, values);
    if (!changes) {
      navigate(settingsHref);
      return;
    }
    update.mutate(changes, {
      onSuccess: () => {
        flash.reportSuccess(`Successfully updated the settings of ${values.name.trim()}.`);
        navigate(settingsHref);
      },
      onError: (error) => flash.reportFailure(error, 'Failed to update the API settings'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit API settings</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={update.isPending}
            onCancel={() => navigate(settingsHref)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">API details</Header>}>
            <SpaceBetween size="l">
              <ApiSettingsFields values={values} errors={shownErrors ?? {}} onChange={change} />
              <CompressionFields values={values} errors={shownErrors} onChange={change} />
            </SpaceBetween>
          </Container>
          <BinaryMediaTypes values={values} errors={shownErrors} onChange={change} />
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture: the settings UpdateRestApi changes in the emulator. */
export function EditRestApiSettingsPage() {
  const apiId = useParams().apiId ?? '';
  const query = useRestApi(apiId);
  const { error, refetch } = query;
  const openedWith = freshData(query);
  // A later read that fails leaves the form and what the user typed
  if (openedWith) {
    return (
      <OpenedForm openedWith={openedWith}>
        {(api) => <EditRestApiSettingsForm api={api} />}
      </OpenedForm>
    );
  }
  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="API not found"
        message={`The REST API ${apiId} does not exist or was deleted.`}
        backHref={apigatewayPaths.apis}
        backText="Back to APIs"
      />
    );
  }
  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="API" onRetry={() => void refetch()} />;
  }
  return <LoadingState text="Loading API" />;
}
