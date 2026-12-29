import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FileUpload from '@cloudscape-design/components/file-upload';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { type ReactNode, useState } from 'react';

import type { ApiError } from '../../../api/client';
import { DialogError } from '../../../components/DialogError';
import { dialogFailure } from '../../../components/dialog-failure';
import { InfoLink } from '../../../components/InfoLink';
import { SAMPLE_TEMPLATES_URL, TEMPLATES_URL } from '../documentation';
import { FILE_UPLOAD_STRINGS } from './file-upload-strings';
import {
  MAX_TEMPLATE_BODY_BYTES,
  type PreparedTemplate,
  type TemplateDraft,
  type TemplateSource,
  validateTemplateDraft,
} from './template-draft';

/** The API makes it with the first large template (see templates-service.ts of the API). */
const TEMPLATE_BUCKET_PREFIX = 'playground-cf-templates-';

interface TemplateSectionsProps {
  draft: TemplateDraft;
  onChange: (draft: TemplateDraft) => void;
  prepared: PreparedTemplate | null;
  error: ApiError | null;
  isPreparing: boolean;
  showsErrors: boolean;
  /** For a stack that exists: its template can be used again. */
  hasPreviousTemplate: boolean;
}

function sourceNote({ source, file }: TemplateDraft, prepared: PreparedTemplate | null): ReactNode {
  if (prepared?.url) return `S3 URL: ${prepared.url}`;
  if (source === 'url') return null;
  if (!file)
    return `S3 URL: Only for a template file of more than ${MAX_TEMPLATE_BODY_BYTES} bytes`;
  return file.size > MAX_TEMPLATE_BODY_BYTES
    ? 'S3 URL: Will be generated when template file is uploaded'
    : 'S3 URL: None. A file of this size goes to CloudFormation directly.';
}

interface NewTemplateProps extends Pick<TemplateSectionsProps, 'draft' | 'onChange' | 'prepared'> {
  isDisabled: boolean;
  errorText: string | null;
}

function NewTemplate({ draft, onChange, prepared, isDisabled, errorText }: NewTemplateProps) {
  const isLargeFile = draft.source === 'file' && (draft.file?.size ?? 0) > MAX_TEMPLATE_BODY_BYTES;
  const note = sourceNote(draft, prepared);
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Specify template" />}
          description={
            <>
              This{' '}
              <Link href={SAMPLE_TEMPLATES_URL} external>
                GitHub repository
              </Link>{' '}
              contains sample CloudFormation templates that can help you get started on new
              infrastructure projects.{' '}
              <Link href={TEMPLATES_URL} external>
                Learn more
              </Link>
            </>
          }
        >
          Specify template
        </Header>
      }
      footer={note && <Box color="text-body-secondary">{note}</Box>}
    >
      <SpaceBetween size="l">
        <FormField
          stretch
          label="Template source"
          description="A template is a JSON or YAML file that describes your stack's resources and properties."
        >
          <Tiles
            value={draft.source}
            items={[
              {
                value: 'url',
                label: 'Amazon S3 URL',
                description: 'Provide an Amazon S3 URL to your template.',
                disabled: isDisabled,
              },
              {
                value: 'file',
                label: 'Upload a template file',
                description: 'Upload your template directly to the console.',
                disabled: isDisabled,
              },
            ]}
            onChange={({ detail }) =>
              onChange({ ...draft, source: detail.value as TemplateSource })
            }
          />
        </FormField>
        {draft.source === 'url' ? (
          <FormField
            stretch
            label="Amazon S3 URL"
            constraintText="Amazon S3 template URL"
            errorText={errorText}
          >
            <Input
              value={draft.url}
              disabled={isDisabled}
              placeholder="https://"
              onChange={({ detail }) => onChange({ ...draft, url: detail.value })}
            />
          </FormField>
        ) : (
          <FormField label="Upload a template file" errorText={errorText}>
            <FileUpload
              value={draft.file ? [draft.file] : []}
              i18nStrings={FILE_UPLOAD_STRINGS}
              constraintText="JSON or YAML formatted file"
              accept=".json,.yaml,.yml,.template,.txt"
              showFileSize
              onChange={({ detail }) => {
                if (!isDisabled) onChange({ ...draft, file: detail.value[0] ?? null });
              }}
            />
          </FormField>
        )}
        {isLargeFile && (
          <Alert type="info" header="Playground stores this file in Amazon S3">
            CloudFormation takes a template of more than {MAX_TEMPLATE_BODY_BYTES} bytes only from
            Amazon S3. With Next, Playground puts it into a private bucket whose name begins with{' '}
            {TEMPLATE_BUCKET_PREFIX}. Playground makes this bucket when it is needed for the first
            time, and never deletes it or the templates in it.
          </Alert>
        )}
      </SpaceBetween>
    </Container>
  );
}

/** Step 1 of all three forms: which template. */
export function TemplateSections({
  draft,
  onChange,
  prepared,
  error,
  isPreparing,
  showsErrors,
  hasPreviousTemplate,
}: TemplateSectionsProps) {
  const failure = dialogFailure(error, 'The template cannot be used');
  /** Where "Replace existing template" goes back to. */
  const [newSource, setNewSource] = useState<TemplateSource>(
    draft.source === 'previous' ? 'url' : draft.source,
  );

  function change(changed: TemplateDraft): void {
    if (changed.source !== 'previous') setNewSource(changed.source);
    onChange(changed);
  }

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Prerequisite - Prepare template</Header>}>
        <FormField
          stretch
          label="Prepare template"
          description="Every stack is based on a template. A template is a JSON or YAML file that contains configuration information about the AWS resources you want to include in the stack."
        >
          {hasPreviousTemplate ? (
            <Tiles
              value={draft.source === 'previous' ? 'previous' : 'new'}
              items={[
                {
                  value: 'previous',
                  label: 'Use existing template',
                  description: 'Proceed with the template you are already using for this stack.',
                  disabled: isPreparing,
                },
                {
                  value: 'new',
                  label: 'Replace existing template',
                  description: 'Replace your existing template with a new template.',
                  disabled: isPreparing,
                },
              ]}
              onChange={({ detail }) =>
                change({ ...draft, source: detail.value === 'previous' ? 'previous' : newSource })
              }
            />
          ) : (
            <Tiles
              value="existing"
              items={[
                {
                  value: 'existing',
                  label: 'Choose an existing template',
                  description: 'Upload or choose an existing template.',
                },
              ]}
            />
          )}
        </FormField>
      </Container>
      {draft.source !== 'previous' && (
        <NewTemplate
          draft={draft}
          onChange={change}
          prepared={prepared}
          isDisabled={isPreparing}
          errorText={showsErrors ? validateTemplateDraft(draft) : null}
        />
      )}
      {failure && <DialogError error={failure} />}
    </SpaceBetween>
  );
}
