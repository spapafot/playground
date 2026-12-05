import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { dynamodbPaths } from '../dynamodb-paths';
import { usePutItem } from '../dynamodb-queries';
import type { Item, TableDetail } from '../dynamodb-types';
import { describeKey, extractKey, getTableKeySchema, type KeySchema } from '../explore/item-keys';
import { AttributeRowsTable } from './AttributeRowsTable';
import {
  createKeyRows,
  hasRowErrors,
  itemToRows,
  rowsToItem,
  validateItemKeys,
  validateRows,
  type ItemFormErrors,
} from './item-form-model';
import { formatItemJson, parseItemJson, type KeyTypeHints } from './item-json';
import { ItemJsonView } from './ItemJsonView';

export type ItemEditorMode = 'create' | 'edit' | 'duplicate';
type EditorView = 'form' | 'json';

const HTTP_CONFLICT = 409;
const LEARN_MORE_HREF =
  'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/WorkingWithItems.html';
const NO_ERRORS: ItemFormErrors = {};

const VIEW_OPTIONS = [
  { id: 'form', text: 'Form' },
  { id: 'json', text: 'JSON view' },
];

interface ItemEditorProps {
  mode: ItemEditorMode;
  table: TableDetail;
  /** The item to edit or duplicate; null starts from the key attributes only. */
  initialItem: Item | null;
}

function buildKeyTypeHints(keySchema: KeySchema): KeyTypeHints {
  const hints: Record<string, KeySchema['partitionKey']['type']> = {
    [keySchema.partitionKey.name]: keySchema.partitionKey.type,
  };
  if (keySchema.sortKey) {
    hints[keySchema.sortKey.name] = keySchema.sortKey.type;
  }
  return hints;
}

function isSameKey(first: Item, second: Item): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

/** Create item, Edit item and Duplicate item share this form with a Form and a JSON view. */
export function ItemEditor({ mode, table, initialItem }: ItemEditorProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const putItem = usePutItem(table.name);
  const keySchema = getTableKeySchema(table);
  const keyTypes = buildKeyTypeHints(keySchema);
  const originalKey = initialItem ? extractKey(initialItem, keySchema) : null;
  const isEdit = mode === 'edit';

  const [view, setView] = useState<EditorView>('form');
  const [rows, setRows] = useState(() =>
    initialItem ? itemToRows(initialItem, keySchema) : createKeyRows(keySchema),
  );
  const [isDynamoDbJson, setIsDynamoDbJson] = useState(true);
  const [jsonText, setJsonText] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  // Form errors stay hidden until the first save, then follow every edit.
  const [hasTriedSave, setHasTriedSave] = useState(false);
  const formErrors = hasTriedSave ? validateRows(rows) : NO_ERRORS;

  function changeView(nextView: EditorView): void {
    if (nextView === view) {
      return;
    }
    if (nextView === 'json') {
      setJsonText(formatItemJson(rowsToItem(rows), isDynamoDbJson));
      setJsonError(null);
      setView('json');
      return;
    }
    const parsed = parseItemJson(jsonText, isDynamoDbJson, keyTypes);
    if (!parsed.ok) {
      setJsonError(parsed.error);
      return;
    }
    setRows(itemToRows(parsed.value, keySchema));
    setView('form');
  }

  function changeJsonFormat(nextIsDynamoDbJson: boolean): void {
    const parsed = parseItemJson(jsonText, isDynamoDbJson, keyTypes);
    if (!parsed.ok) {
      setJsonError(parsed.error);
      return;
    }
    setJsonText(formatItemJson(parsed.value, nextIsDynamoDbJson));
    setJsonError(null);
    setIsDynamoDbJson(nextIsDynamoDbJson);
  }

  /** The item to save, or null after showing why it cannot be saved. */
  function buildItemToSave(): Item | null {
    if (view === 'form') {
      setHasTriedSave(true);
      return hasRowErrors(validateRows(rows)) ? null : rowsToItem(rows);
    }
    const parsed = parseItemJson(jsonText, isDynamoDbJson, keyTypes);
    if (!parsed.ok) {
      setJsonError(parsed.error);
      return null;
    }
    const keyProblem = validateItemKeys(parsed.value, keySchema);
    if (keyProblem) {
      setJsonError(keyProblem);
      return null;
    }
    return parsed.value;
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    const item = buildItemToSave();
    if (!item) {
      return;
    }
    const key = extractKey(item, keySchema);
    if (isEdit && originalKey && !isSameKey(key, originalKey)) {
      setJsonError("Key attribute values can't be changed. Duplicate the item to use a new key.");
      return;
    }
    putItem.mutate(
      { item, mode: isEdit ? 'replace' : 'create' },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: isEdit
              ? 'The item was saved successfully.'
              : 'The item was created successfully.',
          });
          navigate(dynamodbPaths.exploreTable(table.name));
        },
        onError: (error) => {
          if (error.status === HTTP_CONFLICT && !isEdit) {
            notify({
              type: 'error',
              header: 'Failed to create item',
              content: `An item with the key ${describeKey(key)} already exists.`,
            });
            return;
          }
          reportError(error, isEdit ? 'Failed to save item' : 'Failed to create item');
        },
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description={
              <>
                You can add, remove, or edit the attributes of an item. You can nest attributes
                inside other attributes up to 32 levels deep.{' '}
                <Link external href={LEARN_MORE_HREF}>
                  Learn more
                </Link>
              </>
            }
            actions={
              <SegmentedControl
                label="Choose the type of editor"
                selectedId={view}
                options={VIEW_OPTIONS}
                onChange={({ detail }) => changeView(detail.selectedId as EditorView)}
              />
            }
          >
            {isEdit ? 'Edit item' : 'Create item'}
          </Header>
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              formAction="none"
              onClick={() => navigate(dynamodbPaths.exploreTable(table.name))}
            >
              Cancel
            </Button>
            <Button variant="primary" loading={putItem.isPending}>
              {isEdit ? 'Save and close' : 'Create item'}
            </Button>
          </SpaceBetween>
        }
      >
        {view === 'form' ? (
          <AttributeRowsTable
            rows={rows}
            errors={formErrors}
            areKeysLocked={isEdit}
            onChange={setRows}
          />
        ) : (
          <ItemJsonView
            text={jsonText}
            isDynamoDbJson={isDynamoDbJson}
            errorText={jsonError}
            onTextChange={(text) => {
              setJsonText(text);
              setJsonError(null);
            }}
            onDynamoDbJsonChange={changeJsonFormat}
          />
        )}
      </Form>
    </form>
  );
}
