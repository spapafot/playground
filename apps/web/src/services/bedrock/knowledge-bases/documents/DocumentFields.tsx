import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FileUpload from '@cloudscape-design/components/file-upload';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Tiles from '@cloudscape-design/components/tiles';

import { fileUploadStrings } from '../../components/file-upload-strings';
import { S3LocationField } from '../../components/S3LocationField';
import { NAME_CONSTRAINT } from '../knowledge-bases-format';
import {
  ACCEPTED_FILES,
  BASE64_MIME_TYPES,
  type DocumentDraft,
  type DocumentErrors,
  type DocumentFormKind,
  documentId,
  type InlineFormat,
} from './document-form';

const MIME_TYPE_OPTIONS = BASE64_MIME_TYPES.map((value) => ({ value }));
const UPLOAD_STRINGS = fileUploadStrings('Choose file');
const INPUT_ITEMS = [
  {
    value: 'UPLOAD',
    label: 'Upload',
    description: 'Upload files to add to your data source.',
  },
  {
    value: 'INLINE',
    label: 'Add document inline',
    description: 'Enter text content to add as a document to your data source.',
  },
];
const FORMAT_ITEMS = [
  { value: 'TEXT', label: 'Plain text', description: 'Include only textual data.' },
  {
    value: 'BASE64',
    label: 'Base64 encoded string',
    description: 'Include multimodal data by encoding its byte value as a Base64-encoded string.',
  },
];

interface DocumentFieldsProps {
  number: number;
  kind: DocumentFormKind;
  value: DocumentDraft;
  errors: DocumentErrors;
  /** The data source has a document with this identifier or URI. */
  replacesDocument: boolean;
  onChange: (changes: Partial<DocumentDraft>) => void;
  /** Missing for the only document of the form. */
  onRemove?: () => void;
}

type ContentProps = Pick<DocumentFieldsProps, 'value' | 'errors' | 'onChange'>;

function InlineContent({ value, errors, onChange }: ContentProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Document format">
        <RadioGroup
          value={value.format}
          items={FORMAT_ITEMS}
          onChange={({ detail }) => onChange({ format: detail.value as InlineFormat })}
        />
      </FormField>
      {value.format === 'TEXT' ? (
        <FormField label="Plain text" errorText={errors.text}>
          <Textarea
            value={value.text}
            onChange={({ detail }) => onChange({ text: detail.value })}
          />
        </FormField>
      ) : (
        <>
          <FormField label="MIME type">
            <Select
              selectedOption={{ value: value.base64MimeType }}
              options={MIME_TYPE_OPTIONS}
              onChange={({ detail }) =>
                onChange({ base64MimeType: detail.selectedOption.value ?? value.base64MimeType })
              }
            />
          </FormField>
          <FormField label="Base64 encoded string" errorText={errors.base64}>
            <Textarea
              value={value.base64}
              spellcheck={false}
              onChange={({ detail }) => onChange({ base64: detail.value })}
            />
          </FormField>
        </>
      )}
    </SpaceBetween>
  );
}

function DirectContent({ value, errors, onChange }: ContentProps) {
  return (
    <SpaceBetween size="l">
      <FormField>
        <Tiles
          ariaLabel="Content of the document"
          value={value.input}
          items={INPUT_ITEMS}
          onChange={({ detail }) => onChange({ input: detail.value as DocumentDraft['input'] })}
        />
      </FormField>
      {value.input === 'UPLOAD' ? (
        <FormField
          label="Upload document"
          constraintText="Limit: 1 file (5MB). Format: .pdf, .md, .txt, .doc, .docx, .html, .csv, .xls, .xlsx"
          errorText={errors.file}
        >
          <FileUpload
            value={value.file ? [value.file] : []}
            accept={ACCEPTED_FILES}
            showFileSize
            i18nStrings={UPLOAD_STRINGS}
            onChange={({ detail }) => onChange({ file: detail.value[0] ?? null })}
          />
        </FormField>
      ) : (
        <InlineContent value={value} errors={errors} onChange={onChange} />
      )}
    </SpaceBetween>
  );
}

/** The fields of one new document. */
export function DocumentFields({
  number,
  kind,
  value,
  errors,
  replacesDocument,
  onChange,
  onRemove,
}: DocumentFieldsProps) {
  const replaceWarning = replacesDocument
    ? 'The data source has this document already. It will be replaced.'
    : undefined;
  return (
    <ExpandableSection
      variant="container"
      defaultExpanded
      headingTagOverride="h2"
      headerText={documentId(value, kind) || 'Document'}
      headerActions={
        onRemove && (
          <Button formAction="none" ariaLabel={`Remove document ${number}`} onClick={onRemove}>
            Remove
          </Button>
        )
      }
    >
      <SpaceBetween size="l">
        {kind.hasIds && (
          <FormField
            label="Document identifier"
            constraintText={NAME_CONSTRAINT}
            warningText={replaceWarning}
            errorText={errors.id}
          >
            <Input value={value.id} onChange={({ detail }) => onChange({ id: detail.value })} />
          </FormField>
        )}
        {kind.origin === 'DIRECT' && (
          <DirectContent value={value} errors={errors} onChange={onChange} />
        )}
        {kind.origin === 'S3' && (
          <FormField
            label="S3 URI"
            description="The file to add to the Knowledge Base."
            warningText={kind.hasIds ? undefined : replaceWarning}
            errorText={errors.s3Uri}
          >
            <S3LocationField
              value={value.s3Uri}
              ariaLabel="S3 URI"
              placeholder="s3://bucket-name/prefix/object"
              invalid={Boolean(errors.s3Uri)}
              onChange={(s3Uri) => onChange({ s3Uri })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </ExpandableSection>
  );
}
