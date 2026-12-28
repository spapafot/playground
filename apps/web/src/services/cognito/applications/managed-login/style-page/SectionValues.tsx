import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { EMPTY_VALUE } from '../../../../../config';
import type { StyleAsset } from '../../applications-types';
import { assetFileText, assetUrl, findImage } from '../style-editor/style-assets';
import {
  type FieldGroup,
  type FieldSet,
  type StyleField,
  type StyleSection,
} from '../style-editor/style-fields';
import {
  FULL_OPACITY_PERCENT,
  type StyleMode,
  toColorParts,
  toCssColor,
} from '../style-editor/style-settings';
import { readChoice, type StyleDraft } from '../style-editor/use-style-draft';

const COLUMNS = 3;

interface ValueContext {
  draft: StyleDraft;
  mode: StyleMode;
  assets: readonly StyleAsset[];
}

function ColorValue({ stored }: { stored: string }) {
  const color = toColorParts(stored);
  if (!color) return <>{stored || EMPTY_VALUE}</>;
  return (
    <span className="style-value">
      <span
        className="style-value__swatch"
        style={{ backgroundColor: toCssColor(stored) }}
        aria-hidden
      />
      {color.opacity === FULL_OPACITY_PERCENT ? color.hex : `${color.hex} (${color.opacity}%)`}
    </span>
  );
}

function ImageValue({ asset }: { asset: StyleAsset | undefined }) {
  const url = assetUrl(asset);
  if (!asset || !url) return <>From Cognito</>;
  return (
    <span className="style-value">
      <img className="style-value__image" src={url} alt="" />
      {assetFileText(asset)}
    </span>
  );
}

function FieldValue({ field, draft, mode, assets }: ValueContext & { field: StyleField }) {
  switch (field.kind) {
    case 'color':
      return <ColorValue stored={String(draft.valueOf(field.paths[0] ?? '', mode) ?? '')} />;
    case 'number': {
      const size = draft.valueOf(field.paths[0] ?? '', mode);
      return <>{size === undefined ? EMPTY_VALUE : `${String(size)} px`}</>;
    }
    case 'switches': {
      if (!field.label)
        return <>{draft.valueOf(field.switches[0]?.path ?? '', mode) ? 'Yes' : 'No'}</>;
      const ticked = field.switches.filter(({ path }) => draft.valueOf(path, mode) === true);
      return <>{ticked.map(({ label }) => label).join(', ') || EMPTY_VALUE}</>;
    }
    case 'list': {
      const entries = draft.valueOf(field.path, mode);
      return <>{(Array.isArray(entries) && entries.join(', ')) || EMPTY_VALUE}</>;
    }
    case 'choice': {
      const { selected, stored } = readChoice(draft, field, mode);
      return <>{selected?.label ?? (stored || EMPTY_VALUE)}</>;
    }
    case 'image':
      return <ImageValue asset={findImage(assets, field.category, mode)} />;
  }
}

function setTitle(group: FieldGroup, fieldSet: FieldSet): string | undefined {
  // Without a title, the label of the only field says the same
  if (group.hidesTitle) return undefined;
  return fieldSet.title ? `${group.title} - ${fieldSet.title}` : group.title;
}

/** A single switch has no label above it, only its own. */
function labelOf(field: StyleField): string {
  return field.kind === 'switches' ? (field.label ?? field.switches[0]?.label ?? '') : field.label;
}

function toItems(section: StyleSection, context: ValueContext): KeyValuePairsProps.Item[] {
  const isOn = (path: string | undefined) => !path || context.draft.valueOf(path, 'light') === true;
  return section.groups
    .filter(({ shownWhen }) => isOn(shownWhen))
    .flatMap((group) =>
      group.sets.map((fieldSet) => ({
        type: 'group' as const,
        title: setTitle(group, fieldSet),
        items: fieldSet.fields
          .filter((field) => field.kind !== 'image' || isOn(field.shownWhen))
          .map((field) => ({
            label: labelOf(field),
            value: <FieldValue {...context} field={field} />,
          })),
      })),
    );
}

/** The saved settings of some sections, one container for each. Built without a capture. */
export function SectionValues({
  sections,
  ...context
}: ValueContext & { sections: readonly StyleSection[] }) {
  return (
    <SpaceBetween size="l">
      {sections.map((section) => (
        <Container
          key={section.id}
          header={
            <Header variant="h2" description={section.description}>
              {section.title}
            </Header>
          }
        >
          <KeyValuePairs columns={COLUMNS} items={toItems(section, context)} />
        </Container>
      ))}
    </SpaceBetween>
  );
}
