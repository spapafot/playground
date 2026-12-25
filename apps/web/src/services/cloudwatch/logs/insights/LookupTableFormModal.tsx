import FileUpload, { type FileUploadProps } from '@cloudscape-design/components/file-upload';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { freshData } from '../../../../api/fresh-data';
import { useEditForm } from '../../../../api/use-edit-form';
import { saveFailure } from '../../../../api/use-loaded-state';
import { ChangedFieldsAlert } from '../../../../components/ChangedFieldsAlert';
import { FormModal } from '../../../../components/FormModal';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { isSameValue } from '../../../../utils/changed-fields';
import type { FieldTexts } from '../../../../utils/edited-form';
import {
  MAX_LOOKUP_TABLE_BYTES,
  MAX_LOOKUP_TABLE_DESCRIPTION_LENGTH,
  validateLookupTableCsv,
  validateLookupTableName,
} from './lookup-table-csv';
import type { LookupTable, LookupTableInput } from './lookup-tables-api';
import { lookupTableKeys, useLookupTable, useSaveLookupTable } from './lookup-tables-queries';

const HTTP_CONFLICT = 409;
const CSV_ROWS = 12;

const FILE_UPLOAD_STRINGS: FileUploadProps.I18nStrings = {
  uploadButtonText: () => 'Choose file',
  dropzoneText: () => 'Drop a CSV file to upload',
  removeFileAriaLabel: (_fileIndex, fileName) => `Remove file ${fileName}`,
  limitShowFewer: 'Show fewer files',
  limitShowMore: 'Show more files',
  errorIconAriaLabel: 'Error',
  warningIconAriaLabel: 'Warning',
};

interface FormErrors {
  name?: string;
  description?: string;
  tableBody?: string;
}

function tableSettings(table: LookupTable | undefined): LookupTableInput {
  return { description: table?.description ?? '', tableBody: table?.tableBody ?? '' };
}

/** What the fields say, to name the stored values that a save replaces. */
function describeTable({ description, tableBody }: LookupTableInput): FieldTexts {
  return { Description: description ?? '', 'CSV content': tableBody };
}

interface LookupTableFormProps {
  /** The table to update; a new table when absent. */
  table?: LookupTable;
  onSaved: (name: string) => void;
  onDismiss: () => void;
}

function LookupTableForm({ table, onSaved, onDismiss }: LookupTableFormProps) {
  const isNew = table === undefined;
  const { notify } = useNotifications();
  const saveTable = useSaveLookupTable(isNew);
  const [name, setName] = useState(table?.name ?? '');
  const form = useEditForm(lookupTableKeys.detail(name), table, tableSettings, {
    describe: describeTable,
  });
  const { description, tableBody } = form.values;
  const isNameTaken = isNew && saveTable.error?.status === HTTP_CONFLICT;
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<FormErrors>({});

  async function chooseFile(chosen: File[]): Promise<void> {
    setFiles(chosen);
    const [file] = chosen;
    if (!file) return;
    if (file.size > MAX_LOOKUP_TABLE_BYTES) {
      setErrors((current) => ({ ...current, tableBody: 'The CSV file can be up to 10 MB.' }));
      return;
    }
    form.change({ tableBody: await file.text() });
    setErrors((current) => ({ ...current, tableBody: undefined }));
  }

  function validate(): FormErrors {
    const found: FormErrors = {};
    const nameError = isNew ? validateLookupTableName(name) : null;
    if (nameError) found.name = nameError;
    if (description.length > MAX_LOOKUP_TABLE_DESCRIPTION_LENGTH) {
      found.description = 'The description can have up to 1,024 characters.';
    }
    const csvError = validateLookupTableCsv(tableBody);
    if (csvError) found.tableBody = csvError;
    return found;
  }

  function save(): void {
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (!isNew && isSameValue(form.values, form.opened)) {
      onDismiss();
      return;
    }
    saveTable.mutate(
      { name, input: form.values, loaded: isNew ? undefined : form.opened },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Lookup table ${name} was ${isNew ? 'created' : 'updated'}.`,
          });
          onSaved(name);
        },
        onError: (error) => {
          if (isNew && error.status === HTTP_CONFLICT) setErrors({ name: error.message });
          else form.reloadAfter(error);
        },
      },
    );
  }

  return (
    <FormModal
      size="large"
      header={isNew ? 'Create lookup table' : `Edit ${table.name}`}
      saveLabel={isNew ? 'Create lookup table' : 'Save changes'}
      saving={saveTable.isPending}
      error={
        isNameTaken
          ? undefined
          : saveFailure(saveTable.error, `Failed to ${isNew ? 'create' : 'update'} lookup table`)
      }
      onSave={save}
      onDismiss={onDismiss}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Form>
          <SpaceBetween size="m">
            {isNew && (
              <FormField
                label="Table name"
                constraintText="Up to 256 letters, numbers and underscores. Queries use the name in the lookup command."
                errorText={errors.name}
              >
                <Input value={name} onChange={({ detail }) => setName(detail.value)} />
              </FormField>
            )}
            <FormField
              label={
                <>
                  Description - <i>optional</i>
                </>
              }
              constraintText="Up to 1,024 characters."
              errorText={errors.description}
            >
              <Input
                value={description}
                onChange={({ detail }) => form.change({ description: detail.value })}
              />
            </FormField>
            <FormField
              label="CSV file"
              description="Choose a CSV file to fill the content below, or type the content."
            >
              <FileUpload
                value={files}
                accept=".csv,text/csv,text/plain"
                showFileSize
                i18nStrings={FILE_UPLOAD_STRINGS}
                onChange={({ detail }) => void chooseFile(detail.value)}
              />
            </FormField>
            <FormField
              label="CSV content"
              description={isNew ? undefined : 'Saving replaces the whole content of the table.'}
              constraintText="The first row names the columns. UTF-8, up to 10 MB."
              errorText={errors.tableBody}
              stretch
            >
              <Textarea
                value={tableBody}
                rows={CSV_ROWS}
                spellcheck={false}
                placeholder={'code,label\nE100,Timeout'}
                onChange={({ detail }) => form.change({ tableBody: detail.value })}
              />
            </FormField>
            {form.hasChanged && (
              <ChangedFieldsAlert setting="The lookup table" replaced={form.replaced} />
            )}
          </SpaceBetween>
        </Form>
      </form>
    </FormModal>
  );
}

/** Reads the table to edit first, so the form starts from its current content. */
function EditLookupTable({
  name,
  onSaved,
  onDismiss,
}: Omit<LookupTableFormModalProps, 'name'> & {
  name: string;
}) {
  const query = useLookupTable(name);
  const { error, refetch } = query;
  const table = freshData(query);
  if (table) return <LookupTableForm table={table} onSaved={onSaved} onDismiss={onDismiss} />;
  return (
    <Modal visible header={`Edit ${name}`} closeAriaLabel="Close dialog" onDismiss={onDismiss}>
      {error ? (
        <ResourceErrorAlert
          error={error}
          resourceLabel="lookup table"
          onRetry={() => void refetch()}
        />
      ) : (
        <LoadingState text="Loading lookup table" />
      )}
    </Modal>
  );
}

interface LookupTableFormModalProps {
  /** The table to edit; "Create lookup table" when null. */
  name: string | null;
  onSaved: (name: string) => void;
  onDismiss: () => void;
}

/** "Create lookup table" and its edit form (built without a capture). */
export function LookupTableFormModal({ name, onSaved, onDismiss }: LookupTableFormModalProps) {
  if (name === null) return <LookupTableForm onSaved={onSaved} onDismiss={onDismiss} />;
  return <EditLookupTable name={name} onSaved={onSaved} onDismiss={onDismiss} />;
}
