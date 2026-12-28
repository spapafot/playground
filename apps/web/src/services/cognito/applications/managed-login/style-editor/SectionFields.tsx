import Box from '@cloudscape-design/components/box';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { shownVariant } from './settings-view';
import { type FieldGroup, type FieldSet, pathsOf, type StyleSection } from './style-fields';
import { hasModes } from './style-settings';
import { type FieldContext, StyleFieldInput } from './StyleFieldInput';

interface FieldSetsProps extends FieldContext {
  showErrors: boolean;
}

function Fields({ fieldSet, showErrors, ...context }: FieldSetsProps & { fieldSet: FieldSet }) {
  const { mode, draft } = context;
  const fields = fieldSet.fields.filter(
    (field) =>
      field.kind !== 'image' || !field.shownWhen || draft.valueOf(field.shownWhen, mode) === true,
  );
  return (
    <SpaceBetween size="m">
      {fields.map((field) => (
        <StyleFieldInput
          key={`${field.label ?? pathsOf(field).join()} ${pathsOf(field).some(hasModes) ? mode : ''}`}
          {...context}
          field={field}
          errorText={showErrors ? draft.errorOf(field, mode) : undefined}
        />
      ))}
    </SpaceBetween>
  );
}

function Group({ group, ...props }: FieldSetsProps & { group: FieldGroup }) {
  return (
    <section className="style-group" aria-label={group.title}>
      <SpaceBetween size="m">
        {!group.hidesTitle && (
          <Box variant="h3" fontSize="heading-xs" padding="n">
            {group.title}
          </Box>
        )}
        {group.sets.map((fieldSet) =>
          fieldSet.title ? (
            <div key={fieldSet.title} role="group" aria-label={fieldSet.title}>
              <SpaceBetween size="s">
                <Box variant="h4" fontSize="heading-xs" padding="n">
                  {fieldSet.title}
                </Box>
                <div className="style-set--titled">
                  <Fields {...props} fieldSet={fieldSet} />
                </div>
              </SpaceBetween>
            </div>
          ) : (
            <Fields key={group.title} {...props} fieldSet={fieldSet} />
          ),
        )}
      </SpaceBetween>
    </section>
  );
}

/** The settings of one section. A color stands for the mode that the preview shows. */
export function SectionFields({
  section,
  variant,
  onVariantChange,
  ...props
}: FieldSetsProps & {
  section: StyleSection;
  variant: string | undefined;
  onVariantChange: (variant: string) => void;
}) {
  const shown = shownVariant(section, variant);
  const variants = section.groups.flatMap((group) => group.variant ?? []);
  const { draft, mode } = props;
  const groups = section.groups.filter(
    ({ shownWhen }) => !shownWhen || draft.valueOf(shownWhen, mode) === true,
  );
  return (
    <SpaceBetween size="m">
      {groups
        .filter((group) => !group.variant)
        .map((group) => (
          <Group key={group.title} {...props} group={group} />
        ))}
      {shown && (
        <Box textAlign="center">
          <SegmentedControl
            label={`${section.title} settings`}
            selectedId={shown}
            options={variants.map((name) => ({ id: name, text: name }))}
            onChange={({ detail }) => onVariantChange(detail.selectedId)}
          />
        </Box>
      )}
      {groups
        .filter((group) => shown && group.variant === shown)
        .map((group) => (
          <Group key={group.title} {...props} group={group} />
        ))}
    </SpaceBetween>
  );
}
