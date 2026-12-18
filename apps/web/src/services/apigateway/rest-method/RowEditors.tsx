import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Checkbox from '@cloudscape-design/components/checkbox';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import Textarea from '@cloudscape-design/components/textarea';

import { useRestModels } from '../rest-models/rest-models-queries';
import type { MappingRow, TemplateRow } from './integration-request-model';
import type { ModelRow, ParameterRow } from './method-request-model';

const TEMPLATE_ROWS = 6;

interface RowsEditorProps<Row> {
  rows: Row[];
  errors: (string | undefined)[];
  onChange: (rows: Row[]) => void;
  addLabel: string;
  empty: string;
}

function replaceRow<Row>(rows: Row[], index: number, changes: Partial<Row>): Row[] {
  return rows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...changes } : row));
}

function removeRow<Row>(rows: Row[], index: number): Row[] {
  return rows.filter((_row, rowIndex) => rowIndex !== index);
}

/** Name and "Required" rows, for query strings and headers of the method request. */
export function ParameterRowsEditor({
  rows,
  errors,
  onChange,
  addLabel,
  empty,
  nameLabel,
}: RowsEditorProps<ParameterRow> & { nameLabel: string }) {
  return (
    <AttributeEditor
      items={rows}
      addButtonText={addLabel}
      removeButtonText="Remove"
      empty={empty}
      onAddButtonClick={() => onChange([...rows, { name: '', required: false }])}
      onRemoveButtonClick={({ detail }) => onChange(removeRow(rows, detail.itemIndex))}
      definition={[
        {
          label: nameLabel,
          errorText: (_row, index) => errors[index],
          control: (row, index) => (
            <Input
              value={row.name}
              ariaLabel={`${nameLabel} ${index + 1}`}
              onChange={({ detail }) => onChange(replaceRow(rows, index, { name: detail.value }))}
            />
          ),
        },
        {
          label: 'Required',
          control: (row, index) => (
            <Checkbox
              checked={row.required}
              ariaLabel={`Required ${index + 1}`}
              onChange={({ detail }) =>
                onChange(replaceRow(rows, index, { required: detail.checked }))
              }
            />
          ),
        },
      ]}
    />
  );
}

/** Name and "Mapped from" rows, for integration request parameters and response headers. */
export function MappingRowsEditor({
  rows,
  errors,
  onChange,
  addLabel,
  empty,
  nameLabel,
  valueLabel,
}: RowsEditorProps<MappingRow> & { nameLabel: string; valueLabel: string }) {
  return (
    <AttributeEditor
      items={rows}
      addButtonText={addLabel}
      removeButtonText="Remove"
      empty={empty}
      onAddButtonClick={() => onChange([...rows, { name: '', mappedFrom: '' }])}
      onRemoveButtonClick={({ detail }) => onChange(removeRow(rows, detail.itemIndex))}
      definition={[
        {
          label: nameLabel,
          errorText: (_row, index) => errors[index],
          control: (row, index) => (
            <Input
              value={row.name}
              ariaLabel={`${nameLabel} ${index + 1}`}
              onChange={({ detail }) => onChange(replaceRow(rows, index, { name: detail.value }))}
            />
          ),
        },
        {
          label: valueLabel,
          control: (row, index) => (
            <Input
              value={row.mappedFrom}
              ariaLabel={`${valueLabel} ${index + 1}`}
              onChange={({ detail }) =>
                onChange(replaceRow(rows, index, { mappedFrom: detail.value }))
              }
            />
          ),
        },
      ]}
    />
  );
}

/** Content type and model rows, for the request body and method response bodies. */
export function ModelRowsEditor({
  apiId,
  rows,
  errors,
  onChange,
  addLabel,
  empty,
}: RowsEditorProps<ModelRow> & { apiId: string }) {
  const { data: models, isPending, error } = useRestModels(apiId);
  const options = (models ?? []).map((model) => ({ value: model.name, label: model.name }));
  return (
    <AttributeEditor
      items={rows}
      addButtonText={addLabel}
      removeButtonText="Remove"
      empty={empty}
      onAddButtonClick={() => onChange([...rows, { contentType: '', model: '' }])}
      onRemoveButtonClick={({ detail }) => onChange(removeRow(rows, detail.itemIndex))}
      definition={[
        {
          label: 'Content type',
          errorText: (_row, index) => errors[index],
          control: (row, index) => (
            <Input
              value={row.contentType}
              placeholder="application/json"
              ariaLabel={`Content type ${index + 1}`}
              onChange={({ detail }) =>
                onChange(replaceRow(rows, index, { contentType: detail.value }))
              }
            />
          ),
        },
        {
          label: 'Model',
          control: (row, index) => (
            <Select
              selectedOption={row.model ? { value: row.model, label: row.model } : null}
              options={options}
              placeholder="Choose a model"
              ariaLabel={`Model ${index + 1}`}
              statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
              loadingText="Loading models"
              errorText="The models could not be loaded."
              onChange={({ detail }) =>
                onChange(replaceRow(rows, index, { model: detail.selectedOption.value ?? '' }))
              }
            />
          ),
        },
      ]}
    />
  );
}

/** Content type and mapping template rows. */
export function TemplateRowsEditor({
  rows,
  errors,
  onChange,
}: Omit<RowsEditorProps<TemplateRow>, 'addLabel' | 'empty'>) {
  return (
    <AttributeEditor
      items={rows}
      addButtonText="Add mapping template"
      removeButtonText="Remove"
      empty="No mapping templates"
      onAddButtonClick={() =>
        onChange([...rows, { contentType: 'application/json', template: '' }])
      }
      onRemoveButtonClick={({ detail }) => onChange(removeRow(rows, detail.itemIndex))}
      definition={[
        {
          label: 'Content type',
          errorText: (_row, index) => errors[index],
          control: (row, index) => (
            <Input
              value={row.contentType}
              ariaLabel={`Template content type ${index + 1}`}
              onChange={({ detail }) =>
                onChange(replaceRow(rows, index, { contentType: detail.value }))
              }
            />
          ),
        },
        {
          label: 'Template body',
          control: (row, index) => (
            <Textarea
              value={row.template}
              rows={TEMPLATE_ROWS}
              spellcheck={false}
              ariaLabel={`Template body ${index + 1}`}
              onChange={({ detail }) =>
                onChange(replaceRow(rows, index, { template: detail.value }))
              }
            />
          ),
        },
      ]}
    />
  );
}

/** One name per row; the rows keep any other fields they already had. */
export function NameRowsEditor<Row extends { name: string }>({
  rows,
  errors,
  onChange,
  addLabel,
  empty,
  nameLabel,
  createRow,
}: RowsEditorProps<Row> & { nameLabel: string; createRow: () => Row }) {
  return (
    <AttributeEditor
      items={rows}
      addButtonText={addLabel}
      removeButtonText="Remove"
      empty={empty}
      onAddButtonClick={() => onChange([...rows, createRow()])}
      onRemoveButtonClick={({ detail }) => onChange(removeRow(rows, detail.itemIndex))}
      definition={[
        {
          label: nameLabel,
          errorText: (_row, index) => errors[index],
          control: (row, index) => (
            <Input
              value={row.name}
              ariaLabel={`${nameLabel} ${index + 1}`}
              onChange={({ detail }) =>
                onChange(replaceRow(rows, index, { name: detail.value } as Partial<Row>))
              }
            />
          ),
        },
      ]}
    />
  );
}
