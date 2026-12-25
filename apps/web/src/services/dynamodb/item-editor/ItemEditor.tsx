import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { JsonBlock } from '../../../components/JsonBlock';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { dynamodbPaths } from '../dynamodb-paths';
import { dynamodbKeys, usePutItem } from '../dynamodb-queries';
import type { Item, TableDetail } from '../dynamodb-types';
import { describeKey, extractKey, getTableKeySchema, type KeySchema } from '../explore/item-keys';
import { AttributeRowsTable } from './AttributeRowsTable';
import {
  createKeyRows,
  hasRowErrors,
  applyItemChanges,
  isSameItem,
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
  /** The key that the page has read the item with. */
  itemKey?: Item;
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

/** Create item, Edit item and Duplicate item share this form with a Form and a JSON view. */
export function ItemEditor({ mode, table, itemKey = {}, initialItem }: ItemEditorProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const putItem = usePutItem(table.name);
  const keySchema = getTableKeySchema(table);
  const keyTypes = buildKeyTypeHints(keySchema);
  const isEdit = mode === 'edit';
  const loaded = useLoadedState(dynamodbKeys.item(table.name, itemKey), initialItem);
  const storedItem = loaded.state;

  const [view, setView] = useState<EditorView>('form');
  const [rows, setRows] = useState(() =>
    initialItem ? itemToRows(initialItem, keySchema) : createKeyRows(keySchema),
  );
  // As the form shows the item, so what it can't show exactly doesn't count as a change
  const [openedItem] = useState(() => rowsToItem(rows));
  const [isDynamoDbJson, setIsDynamoDbJson] = useState(true);
  const [jsonText, setJsonText] = useState('');
  const [itemInJson, setItemInJson] = useState<Item>({});
  const [jsonError, setJsonError] = useState<string | null>(null);
  // Form errors stay hidden until the first save, then follow every edit.
  const [hasTriedSave, setHasTriedSave] = useState(false);
  const formErrors = hasTriedSave ? validateRows(rows) : NO_ERRORS;

  function parseJson() {
    return parseItemJson(jsonText, isDynamoDbJson, keyTypes, itemInJson);
  }

  function showAsJson(item: Item, nextIsDynamoDbJson: boolean): void {
    setItemInJson(item);
    setJsonText(formatItemJson(item, nextIsDynamoDbJson));
    setJsonError(null);
  }

  function changeView(nextView: EditorView): void {
    if (nextView === view) {
      return;
    }
    if (nextView === 'json') {
      showAsJson(rowsToItem(rows), isDynamoDbJson);
      setView('json');
      return;
    }
    const parsed = parseJson();
    if (!parsed.ok) {
      setJsonError(parsed.error);
      return;
    }
    setRows(itemToRows(parsed.value, keySchema));
    setView('form');
  }

  function changeJsonFormat(nextIsDynamoDbJson: boolean): void {
    const parsed = parseJson();
    if (!parsed.ok) {
      setJsonError(parsed.error);
      return;
    }
    showAsJson(parsed.value, nextIsDynamoDbJson);
    setIsDynamoDbJson(nextIsDynamoDbJson);
  }

  /** The item to save, or null after showing why it cannot be saved. */
  function buildItemToSave(): Item | null {
    if (view === 'form') {
      setHasTriedSave(true);
      return hasRowErrors(validateRows(rows)) ? null : rowsToItem(rows);
    }
    const parsed = parseJson();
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
    const editedItem = buildItemToSave();
    if (!editedItem) {
      return;
    }
    const key = extractKey(editedItem, keySchema);
    if (isEdit && !isSameItem(key, extractKey(openedItem, keySchema))) {
      setJsonError("Key attribute values can't be changed. Duplicate the item to use a new key.");
      return;
    }
    const item = storedItem ? applyItemChanges(storedItem, openedItem, editedItem) : editedItem;
    if (isEdit && storedItem && isSameItem(item, storedItem)) {
      navigate(dynamodbPaths.exploreTable(table.name));
      return;
    }
    putItem.mutate(
      isEdit && storedItem
        ? { mode: 'replace', item, loaded: storedItem }
        : { mode: 'create', item },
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
          if (loaded.reloadAfter(error)) {
            return;
          }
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
        <SpaceBetween size="l">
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
          {loaded.hasChanged && storedItem && (
            <ChangedElsewhereAlert setting="The item">
              Saving again replaces only the attributes that you changed.
              <ExpandableSection headerText="Stored item">
                <JsonBlock text={formatItemJson(storedItem, true)} label="Stored item" />
              </ExpandableSection>
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}
