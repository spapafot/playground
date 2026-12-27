import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FileUpload from '@cloudscape-design/components/file-upload';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { fileUploadStrings } from '../../components/file-upload-strings';
import { S3LocationField } from '../../components/S3LocationField';
import {
  ACCEPTED_FILES,
  type DocumentDraft,
  type DocumentErrors,
  type DocumentFormKind,
  INLINE_FORMATS,
} from './document-form';

const TEXT_ROWS = 8;
const UPLOAD_STRINGS = fileUploadStrings('Choose file');
const INPUT_ITEMS = [
  { value: 'UPLOAD', label: 'Upload' },
  { value: 'INLINE', label: 'Add document inline' },
];

interface DocumentFieldsProps {
  title: string;
  kind: DocumentFormKind;
  value: DocumentDraft;
  errors: DocumentErrors;
  /** The data source has a document with this identifier or URI. */
  replacesDocument: boolean;
  onChange: (changes: Partial<DocumentDraft>) => void;
  /** Missing for the only document of the form. */
  onRemove?: () => void;
}

function DirectContent({
  value,
  errors,
  onChange,
}: Pick<DocumentFieldsProps, 'value' | 'errors' | 'onChange'>) {
  return (
    <SpaceBetween size="l">
      <FormField label="Content">
        <RadioGroup
          value={value.input}
          items={INPUT_ITEMS}
          onChange={({ detail }) => onChange({ input: detail.value as DocumentDraft['input'] })}
        />
      </FormField>
      {value.input === 'UPLOAD' ? (
        <FormField
          label="File"
          constraintText="A .txt, .md, .html, .csv, .pdf, .doc, .docx, .xls or .xlsx file of up to 5 MB."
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
        <SpaceBetween size="l">
          <FormField label="Format">
            <Select
              selectedOption={
                INLINE_FORMATS.find((format) => format.value === value.format) ?? null
              }
              options={INLINE_FORMATS}
              onChange={({ detail }) => onChange({ format: detail.selectedOption.value })}
            />
          </FormField>
          <FormField stretch label="Text" errorText={errors.text}>
            <Textarea
              rows={TEXT_ROWS}
              value={value.text}
              placeholder="Enter the text of the document"
              onChange={({ detail }) => onChange({ text: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}

/** The fields of one new document. */
export function DocumentFields({
  title,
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
    <Container
      header={
        <Header
          variant="h2"
          actions={
            onRemove && (
              <Button formAction="none" ariaLabel={`Remove ${title}`} onClick={onRemove}>
                Remove
              </Button>
            )
          }
        >
          {title}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {kind.hasIds && (
          <FormField
            label="Document identifier"
            description="A unique name for the document."
            warningText={replaceWarning}
            errorText={errors.id}
          >
            <Input
              value={value.id}
              placeholder="Enter a document identifier"
              onChange={({ detail }) => onChange({ id: detail.value })}
            />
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
    </Container>
  );
}
