import Container from '@cloudscape-design/components/container';
import FileUpload from '@cloudscape-design/components/file-upload';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { toTagMap, type TagDraft } from '../../../utils/tags';
import { hasTagErrors, toKeyErrors, validateIamTags } from '../iam-tags';
import { iamPaths } from '../iam-paths';
import type { IdentityProviderType } from './identity-providers-api';
import { useCreateOidcProvider, useCreateSamlProvider } from './identity-providers-queries';
import {
  MAX_SAML_NAME_LENGTH,
  validateAudience,
  validateMetadataDocument,
  validateProviderUrl,
  validateSamlName,
} from './identity-provider-model';

const HTTP_CONFLICT = 409;
const HTTP_BAD_REQUEST = 400;

interface ProviderForm {
  type: IdentityProviderType;
  name: string;
  metadataFiles: File[];
  metadataDocument: string | null;
  url: string;
  audience: string;
  tags: TagDraft[];
}

const INITIAL_FORM: ProviderForm = {
  type: 'SAML',
  name: '',
  metadataFiles: [],
  metadataDocument: null,
  url: '',
  audience: '',
  tags: [],
};

type FieldErrors = Partial<Record<'name' | 'metadata' | 'url' | 'audience', string>>;

function validateForm(form: ProviderForm): FieldErrors {
  const errors: FieldErrors =
    form.type === 'SAML'
      ? {
          name: validateSamlName(form.name),
          metadata: validateMetadataDocument(form.metadataDocument),
        }
      : { url: validateProviderUrl(form.url), audience: validateAudience(form.audience) };
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message));
}

/** Built without a capture. */
export function AddIdentityProviderPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createSaml = useCreateSamlProvider();
  const createOidc = useCreateOidcProvider();
  const [form, setForm] = useState(INITIAL_FORM);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [apiErrors, setApiErrors] = useState<FieldErrors>({});
  const tagErrors = validateIamTags(form.tags);
  const errors = hasSubmitted ? { ...validateForm(form), ...apiErrors } : apiErrors;
  const isSubmitting = createSaml.isPending || createOidc.isPending;

  function change(update: Partial<ProviderForm>): void {
    setForm((current) => ({ ...current, ...update }));
    setApiErrors({});
  }

  async function chooseMetadata(files: File[]): Promise<void> {
    change({ metadataFiles: files, metadataDocument: null });
    const [file] = files;
    if (file) change({ metadataFiles: files, metadataDocument: await file.text() });
  }

  function onCreated(name: string, arn: string): void {
    notify({ type: 'success', content: `Identity provider ${name} added.` });
    navigate(iamPaths.identityProvider(arn));
  }

  function onFailed(field: keyof FieldErrors) {
    return (error: ApiError) => {
      if (error.status === HTTP_CONFLICT || error.status === HTTP_BAD_REQUEST) {
        setApiErrors({ [field]: error.message });
        return;
      }
      reportError(error, 'Failed to add the identity provider');
    };
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.keys(validateForm(form)).length > 0 || hasTagErrors(tagErrors)) return;
    const tags = form.tags.length > 0 ? toTagMap(form.tags) : undefined;
    if (form.type === 'SAML') {
      createSaml.mutate(
        { name: form.name, metadataDocument: form.metadataDocument ?? '', tags },
        { onSuccess: (arn) => onCreated(form.name, arn), onError: onFailed('name') },
      );
      return;
    }
    createOidc.mutate(
      { url: form.url, audiences: [form.audience], tags },
      {
        onSuccess: (arn) => onCreated(form.url.replace(/^https:\/\//, ''), arn),
        onError: onFailed('url'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Add an Identity provider</Header>}
        actions={
          <FormActions
            submitLabel="Add provider"
            isSubmitting={isSubmitting}
            onCancel={() => navigate(iamPaths.identityProviders)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Configure provider</Header>}>
            <SpaceBetween size="l">
              <FormField label="Provider type">
                <Tiles
                  ariaLabel="Provider type"
                  value={form.type}
                  onChange={({ detail }) => change({ type: detail.value as IdentityProviderType })}
                  items={[
                    {
                      value: 'SAML',
                      label: 'SAML',
                      description:
                        'Establish trust between your AWS account and a SAML 2.0 compatible Identity Provider such as Shibboleth or Active Directory Federation Services.',
                    },
                    {
                      value: 'OIDC',
                      label: 'OpenID Connect',
                      description:
                        'Establish trust between your AWS account and Identity Provider services, such as Google or Salesforce.',
                    },
                  ]}
                />
              </FormField>
              {form.type === 'SAML' ? (
                <SpaceBetween size="l">
                  <FormField
                    label="Provider name"
                    description="Enter a meaningful name to identify this provider."
                    constraintText={`Maximum ${MAX_SAML_NAME_LENGTH} characters. Use alphanumeric or '._-' characters.`}
                    errorText={errors.name}
                  >
                    <Input
                      value={form.name}
                      onChange={({ detail }) => change({ name: detail.value })}
                    />
                  </FormField>
                  <FormField
                    label="Metadata document"
                    description="This document is issued by your IdP."
                    errorText={errors.metadata}
                  >
                    <FileUpload
                      value={form.metadataFiles}
                      onChange={({ detail }) => void chooseMetadata(detail.value)}
                      accept=".xml,text/xml,application/xml"
                      showFileSize
                      i18nStrings={{
                        uploadButtonText: () => 'Choose file',
                        dropzoneText: () => 'Drop the metadata document here',
                        removeFileAriaLabel: () => 'Remove metadata document',
                        errorIconAriaLabel: 'Error',
                      }}
                    />
                  </FormField>
                </SpaceBetween>
              ) : (
                <SpaceBetween size="l">
                  <FormField
                    label="Provider URL"
                    description="Specify the secure OpenID Connect URL for authentication requests."
                    errorText={errors.url}
                  >
                    <Input
                      value={form.url}
                      placeholder="https://"
                      onChange={({ detail }) => change({ url: detail.value })}
                    />
                  </FormField>
                  <FormField
                    label="Audience"
                    description="Specify the client ID issued by the Identity provider for your app."
                    errorText={errors.audience}
                  >
                    <Input
                      value={form.audience}
                      onChange={({ detail }) => change({ audience: detail.value })}
                    />
                  </FormField>
                </SpaceBetween>
              )}
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Tags are key-value pairs that you can add to AWS resources to help identify, organize, or search for resources."
              >
                Add tags - <i>optional</i>
              </Header>
            }
          >
            <TagsEditor
              tags={form.tags}
              keyErrors={hasSubmitted ? toKeyErrors(tagErrors) : undefined}
              onChange={(tags) => change({ tags })}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
