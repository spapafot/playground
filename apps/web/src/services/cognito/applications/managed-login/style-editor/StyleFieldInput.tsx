import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Slider from '@cloudscape-design/components/slider';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useId, useState } from 'react';

import type { StyleAsset, StyleAssetKey } from '../../applications-types';
import { ASSET_COLOR_MODES, assetFileText, assetUrl, findImage } from './style-assets';
import {
  type ChoiceField,
  type ColorField,
  type ImageField,
  type ListField,
  type NumberField,
  type StyleField,
  type SwitchesField,
} from './style-fields';
import {
  fromColorParts,
  FULL_OPACITY_PERCENT,
  type SettingValue,
  type StyleMode,
  toColorParts,
} from './style-settings';
import { readChoice, type StyleDraft } from './use-style-draft';

const WHOLE_NUMBER_PATTERN = /^\d+$/;
const FALLBACK_COLOR = '#000000';

export interface FieldContext {
  mode: StyleMode;
  draft: StyleDraft;
  assets: readonly StyleAsset[];
  /** Opens the upload for one image of the current mode. */
  onReplaceImage: (image: StyleAssetKey) => void;
}

interface FieldProps<Field> extends FieldContext {
  field: Field;
  errorText?: string;
}

function ColorInput({ field, mode, draft, errorText }: FieldProps<ColorField>) {
  const opacityId = useId();
  const value = String(draft.valueOf(field.paths[0] ?? '', mode) ?? '');
  const color = toColorParts(value);
  // Text that is not a color yet has no opacity, so the one before it stays here
  const [lastOpacity, setLastOpacity] = useState(FULL_OPACITY_PERCENT);
  // What the user types: it can be empty for a moment
  const [opacityText, setOpacityText] = useState<string | null>(null);
  const opacity = color?.opacity ?? lastOpacity;

  function setColor(hex: string, nextOpacity: number): void {
    setLastOpacity(nextOpacity);
    const stored = fromColorParts(hex, nextOpacity) ?? hex;
    draft.change(Object.fromEntries(field.paths.map((path) => [path, stored])), mode);
  }

  function setOpacity(text: string): void {
    setOpacityText(text);
    if (WHOLE_NUMBER_PATTERN.test(text) && Number(text) <= FULL_OPACITY_PERCENT) {
      setColor(color?.hex ?? value, Number(text));
    }
  }

  return (
    <FormField label={field.label} errorText={errorText} stretch>
      <div className="style-color">
        <input
          type="color"
          className="style-color__swatch"
          aria-label={`Pick the color: ${field.label}`}
          value={color ? `#${color.hex.toLowerCase()}` : FALLBACK_COLOR}
          onChange={(event) => setColor(event.target.value, opacity)}
        />
        <Input
          value={color?.hex ?? value}
          onChange={({ detail }) => setColor(detail.value, opacity)}
        />
        <Input
          type="number"
          inputMode="numeric"
          controlId={opacityId}
          // Empty: the label of the field names the color, not this input
          ariaLabelledby=""
          ariaLabel={`Alpha value: ${field.label}`}
          value={opacityText ?? String(opacity)}
          onChange={({ detail }) => setOpacity(detail.value)}
          onBlur={() => setOpacityText(null)}
        />
        <span>%</span>
      </div>
    </FormField>
  );
}

function NumberInput({ field, mode, draft, errorText }: FieldProps<NumberField>) {
  const inputId = useId();
  const value = draft.valueOf(field.paths[0] ?? '', mode);

  function setSize(size: SettingValue): void {
    draft.change(Object.fromEntries(field.paths.map((path) => [path, size])), mode);
  }

  return (
    <FormField label={field.label} errorText={errorText} stretch>
      <div className="style-size">
        <Slider
          min={0}
          max={field.max}
          value={typeof value === 'number' ? Math.min(value, field.max) : 0}
          onChange={({ detail }) => setSize(detail.value)}
        />
        <Input
          type="number"
          inputMode="numeric"
          controlId={inputId}
          value={String(value ?? '')}
          onChange={({ detail }) =>
            setSize(WHOLE_NUMBER_PATTERN.test(detail.value) ? Number(detail.value) : detail.value)
          }
        />
        <span className="style-size__unit">px</span>
      </div>
    </FormField>
  );
}

function SwitchesInput({ field, mode, draft }: FieldProps<SwitchesField>) {
  return (
    <div role={field.label ? 'group' : undefined} aria-label={field.label}>
      {field.label && <Box fontWeight="bold">{field.label}</Box>}
      <SpaceBetween size="m">
        {field.switches.map(({ label, path }) => (
          <Checkbox
            key={path}
            checked={draft.valueOf(path, mode) === true}
            onChange={({ detail }) => draft.change({ [path]: detail.checked }, mode)}
          >
            {label}
          </Checkbox>
        ))}
      </SpaceBetween>
    </div>
  );
}

function ListInput({ field, mode, draft }: FieldProps<ListField>) {
  const stored = draft.valueOf(field.path, mode);
  const entries = Array.isArray(stored) ? stored : [];

  function toggleEntry(value: string, isIncluded: boolean): void {
    const others = entries.filter((entry) => entry !== value);
    // The order of Cognito, so that a box ticked again counts as no change
    draft.change({ [field.path]: (isIncluded ? [...others, value] : others).sort() }, mode);
  }

  return (
    <div role="group" aria-label={field.label}>
      <Box fontWeight="bold">{field.label}</Box>
      <SpaceBetween size="m">
        {field.options.map(({ label, value }) => (
          <Checkbox
            key={value}
            checked={entries.includes(value)}
            onChange={({ detail }) => toggleEntry(value, detail.checked)}
          >
            {label}
          </Checkbox>
        ))}
      </SpaceBetween>
    </div>
  );
}

function ChoiceInput({ field, mode, draft }: FieldProps<ChoiceField>) {
  // A value that no option has stays in the style, and visible, until another is chosen
  const { selected, stored } = readChoice(draft, field, mode);

  return (
    <FormField
      label={field.label}
      constraintText={!selected && stored ? `Stored value: ${stored}` : undefined}
      stretch
    >
      <Tiles
        columns={1}
        value={selected?.label ?? null}
        items={field.options.map(({ label }) => ({ value: label, label }))}
        onChange={({ detail }) => {
          const chosen = field.options.find(({ label }) => label === detail.value);
          if (chosen) draft.change(chosen.settings, mode);
        }}
      />
    </FormField>
  );
}

function ImageInput({ field, mode, assets, onReplaceImage }: FieldProps<ImageField>) {
  const asset = findImage(assets, field.category, mode);
  const url = assetUrl(asset);
  return (
    <div role="group" aria-label={field.label}>
      <SpaceBetween size="xs">
        <Box fontWeight="bold">{field.label}</Box>
        <div className="style-image">
          {url && <img src={url} alt="" />}
          <Box color="text-body-secondary" fontSize="body-s">
            {asset && url ? assetFileText(asset) : 'From Cognito. The preview leaves it out.'}
          </Box>
        </div>
        <Button
          formAction="none"
          ariaLabel={`Replace: ${field.label}`}
          onClick={() =>
            onReplaceImage({
              category: field.category,
              // An image is replaced only by one for the same color mode
              colorMode: asset?.colorMode ?? ASSET_COLOR_MODES[mode],
              resourceId: null,
            })
          }
        >
          Replace
        </Button>
      </SpaceBetween>
    </div>
  );
}

export function StyleFieldInput({ field, ...props }: FieldProps<StyleField>) {
  switch (field.kind) {
    case 'color':
      return <ColorInput {...props} field={field} />;
    case 'number':
      return <NumberInput {...props} field={field} />;
    case 'switches':
      return <SwitchesInput {...props} field={field} />;
    case 'list':
      return <ListInput {...props} field={field} />;
    case 'choice':
      return <ChoiceInput {...props} field={field} />;
    case 'image':
      return <ImageInput {...props} field={field} />;
  }
}
