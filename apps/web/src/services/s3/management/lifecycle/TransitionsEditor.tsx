import AttributeEditor, {
  type AttributeEditorProps,
} from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';

import { formatStorageClass } from '../../s3-format';
import { NEW_TRANSITION, type TransitionDraft, type TransitionErrors } from './lifecycle-draft';

/** In the order objects move through them; S3 only moves objects down this list. */
const TRANSITION_CLASSES = [
  'STANDARD_IA',
  'INTELLIGENT_TIERING',
  'ONEZONE_IA',
  'GLACIER_IR',
  'GLACIER',
  'DEEP_ARCHIVE',
];
const CLASS_OPTIONS = TRANSITION_CLASSES.map((storageClass) => ({
  value: storageClass,
  label: formatStorageClass(storageClass),
}));
const NEWER_VERSIONS_LABEL = 'Number of newer versions to retain - optional';

interface TransitionsEditorProps {
  transitions: TransitionDraft[];
  onChange: (transitions: TransitionDraft[]) => void;
  daysLabel: string;
  /** Adds the number of newer versions, which only noncurrent versions have. */
  hasNewerVersions?: boolean;
  /** One entry per row; empty until the form was submitted once. */
  errors: TransitionErrors[];
}

/** Storage class and days, one row per transition. */
export function TransitionsEditor({
  transitions,
  onChange,
  daysLabel,
  hasNewerVersions = false,
  errors,
}: TransitionsEditorProps) {
  function update(index: number, change: Partial<TransitionDraft>): void {
    onChange(
      transitions.map((row, position) => (position === index ? { ...row, ...change } : row)),
    );
  }

  const newerVersionsField: AttributeEditorProps.FieldDefinition<TransitionDraft> = {
    label: NEWER_VERSIONS_LABEL,
    constraintText: 'Can be 1 to 100 versions. All other noncurrent versions will be moved.',
    control: (row, index) => (
      <Input
        value={row.newerVersions}
        ariaLabel={`${NEWER_VERSIONS_LABEL} ${index + 1}`}
        inputMode="numeric"
        onChange={({ detail }) => update(index, { newerVersions: detail.value })}
      />
    ),
    errorText: (_row, index) => errors[index]?.newerVersions,
  };

  return (
    <AttributeEditor
      items={transitions}
      addButtonText="Add transition"
      removeButtonText="Remove"
      isItemRemovable={() => transitions.length > 1}
      onAddButtonClick={() => onChange([...transitions, { ...NEW_TRANSITION, days: '' }])}
      onRemoveButtonClick={({ detail }) =>
        onChange(transitions.filter((_row, index) => index !== detail.itemIndex))
      }
      definition={[
        {
          label: 'Choose storage class transitions',
          control: (row, index) => (
            <Select
              selectedOption={{
                value: row.storageClass,
                label: formatStorageClass(row.storageClass),
              }}
              options={CLASS_OPTIONS}
              ariaLabel={`Storage class of transition ${index + 1}`}
              onChange={({ detail }) =>
                update(index, { storageClass: detail.selectedOption.value ?? '' })
              }
            />
          ),
        },
        {
          label: daysLabel,
          control: (row, index) => (
            <Input
              value={row.days}
              ariaLabel={`${daysLabel} ${index + 1}`}
              inputMode="numeric"
              onChange={({ detail }) => update(index, { days: detail.value })}
            />
          ),
          errorText: (_row, index) => errors[index]?.days,
        },
        ...(hasNewerVersions ? [newerVersionsField] : []),
      ]}
    />
  );
}
