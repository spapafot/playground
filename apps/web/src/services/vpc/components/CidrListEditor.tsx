import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';

interface CidrListEditorProps {
  label: string;
  /** Names one row, for example "Static IP prefix". */
  itemLabel: string;
  cidrs: readonly string[];
  /** One per row; left out before the first submit. */
  errors?: ReadonlyArray<string | undefined>;
  maxCount: number;
  placeholder: string;
  addButtonText: string;
  /** Shown once the list has its maximum number of rows. */
  fullText: string;
  emptyText: string;
  onChange: (cidrs: string[]) => void;
}

/** A list of CIDR blocks, one per row. */
export function CidrListEditor({
  label,
  itemLabel,
  cidrs,
  errors = [],
  maxCount,
  placeholder,
  addButtonText,
  fullText,
  emptyText,
  onChange,
}: CidrListEditorProps) {
  const isFull = cidrs.length >= maxCount;
  return (
    <AttributeEditor
      items={cidrs.map((cidr) => ({ cidr }))}
      definition={[
        {
          label,
          errorText: (_item, index) => errors[index],
          control: ({ cidr }, index) => (
            <Input
              value={cidr}
              placeholder={placeholder}
              ariaLabel={`${itemLabel} ${index + 1}`}
              onChange={({ detail }) =>
                onChange(cidrs.map((other, item) => (item === index ? detail.value : other)))
              }
            />
          ),
        },
      ]}
      addButtonText={addButtonText}
      disableAddButton={isFull}
      additionalInfo={isFull ? fullText : undefined}
      removeButtonText="Remove"
      removeButtonAriaLabel={({ cidr }) => `Remove ${itemLabel} ${cidr}`}
      empty={emptyText}
      onAddButtonClick={() => onChange([...cidrs, ''])}
      onRemoveButtonClick={({ detail }) =>
        onChange(cidrs.filter((_cidr, index) => index !== detail.itemIndex))
      }
    />
  );
}
