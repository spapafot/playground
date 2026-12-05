import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';

import {
  AUDIO_EXTRACTION_OPTIONS,
  AUDIO_GENERATIVE_OPTIONS,
  DOCUMENT_GRANULARITY_OPTIONS,
  DOCUMENT_TEXT_FORMAT_OPTIONS,
  IMAGE_EXTRACTION_OPTIONS,
  IMAGE_GENERATIVE_OPTIONS,
  type Option,
  VIDEO_EXTRACTION_OPTIONS,
  VIDEO_GENERATIVE_OPTIONS,
} from '../build-assess-format';
import type { StandardOutputSettings } from '../build-assess-types';

interface CheckboxGroupProps<Value extends string> {
  label: string;
  description?: string;
  options: readonly Option<Value>[];
  values: readonly Value[];
  onChange: (values: Value[]) => void;
  errorText?: string | null;
}

/** Checkboxes for a list setting; the values keep the options' order. */
function CheckboxGroup<Value extends string>({
  label,
  description,
  options,
  values,
  onChange,
  errorText,
}: CheckboxGroupProps<Value>) {
  function toggle(value: Value, checked: boolean): void {
    const next = new Set(values);
    if (checked) next.add(value);
    else next.delete(value);
    onChange(options.map((option) => option.value).filter((candidate) => next.has(candidate)));
  }

  return (
    <FormField label={label} description={description} errorText={errorText ?? undefined}>
      <SpaceBetween size="xxs">
        {options.map((option) => (
          <Checkbox
            key={option.value}
            checked={values.includes(option.value)}
            onChange={({ detail }) => toggle(option.value, detail.checked)}
          >
            {option.label}
          </Checkbox>
        ))}
      </SpaceBetween>
    </FormField>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Checkbox checked={checked} onChange={({ detail }) => onChange(detail.checked)}>
      {label}
    </Checkbox>
  );
}

interface StandardOutputFieldsProps {
  value: StandardOutputSettings;
  onChange: (value: StandardOutputSettings) => void;
  errors: { granularity: string | null; textFormats: string | null } | null;
}

/** Built without a capture: the standard output of each file type, one tab per type. */
export function StandardOutputFields({ value, onChange, errors }: StandardOutputFieldsProps) {
  const { document, image, video, audio } = value;

  function change<Key extends keyof StandardOutputSettings>(
    key: Key,
    changes: Partial<StandardOutputSettings[Key]>,
  ): void {
    onChange({ ...value, [key]: { ...value[key], ...changes } });
  }

  return (
    <Tabs
      ariaLabel="File types"
      tabs={[
        {
          id: 'document',
          label: 'Document',
          content: (
            <SpaceBetween size="l">
              <CheckboxGroup
                label="Response granularity"
                description="The levels of the document the extraction describes."
                options={DOCUMENT_GRANULARITY_OPTIONS}
                values={document.granularity}
                onChange={(granularity) => change('document', { granularity })}
                errorText={errors?.granularity}
              />
              <CheckboxGroup
                label="Output format"
                options={DOCUMENT_TEXT_FORMAT_OPTIONS}
                values={document.textFormats}
                onChange={(textFormats) => change('document', { textFormats })}
                errorText={errors?.textFormats}
              />
              <FormField label="Other settings">
                <SpaceBetween size="xxs">
                  <Toggle
                    label="Bounding boxes"
                    checked={document.boundingBox}
                    onChange={(boundingBox) => change('document', { boundingBox })}
                  />
                  <Toggle
                    label="Generative field: summary"
                    checked={document.generativeSummary}
                    onChange={(generativeSummary) => change('document', { generativeSummary })}
                  />
                  <Toggle
                    label="Additional file format (JSON+files)"
                    checked={document.additionalFileFormat}
                    onChange={(additionalFileFormat) =>
                      change('document', { additionalFileFormat })
                    }
                  />
                </SpaceBetween>
              </FormField>
            </SpaceBetween>
          ),
        },
        {
          id: 'image',
          label: 'Image',
          content: (
            <SpaceBetween size="l">
              <CheckboxGroup
                label="Extraction"
                options={IMAGE_EXTRACTION_OPTIONS}
                values={image.extractionCategories}
                onChange={(extractionCategories) => change('image', { extractionCategories })}
              />
              <Toggle
                label="Bounding boxes"
                checked={image.boundingBox}
                onChange={(boundingBox) => change('image', { boundingBox })}
              />
              <CheckboxGroup
                label="Generative fields"
                options={IMAGE_GENERATIVE_OPTIONS}
                values={image.generativeFields}
                onChange={(generativeFields) => change('image', { generativeFields })}
              />
            </SpaceBetween>
          ),
        },
        {
          id: 'video',
          label: 'Video',
          content: (
            <SpaceBetween size="l">
              <CheckboxGroup
                label="Extraction"
                options={VIDEO_EXTRACTION_OPTIONS}
                values={video.extractionCategories}
                onChange={(extractionCategories) => change('video', { extractionCategories })}
              />
              <Toggle
                label="Bounding boxes"
                checked={video.boundingBox}
                onChange={(boundingBox) => change('video', { boundingBox })}
              />
              <CheckboxGroup
                label="Generative fields"
                options={VIDEO_GENERATIVE_OPTIONS}
                values={video.generativeFields}
                onChange={(generativeFields) => change('video', { generativeFields })}
              />
            </SpaceBetween>
          ),
        },
        {
          id: 'audio',
          label: 'Audio',
          content: (
            <SpaceBetween size="l">
              <CheckboxGroup
                label="Extraction"
                options={AUDIO_EXTRACTION_OPTIONS}
                values={audio.extractionCategories}
                onChange={(extractionCategories) => change('audio', { extractionCategories })}
              />
              <FormField label="Transcript settings">
                <SpaceBetween size="xxs">
                  <Toggle
                    label="Speaker labeling"
                    checked={audio.speakerLabeling}
                    onChange={(speakerLabeling) => change('audio', { speakerLabeling })}
                  />
                  <Toggle
                    label="Channel labeling"
                    checked={audio.channelLabeling}
                    onChange={(channelLabeling) => change('audio', { channelLabeling })}
                  />
                </SpaceBetween>
              </FormField>
              <CheckboxGroup
                label="Generative fields"
                options={AUDIO_GENERATIVE_OPTIONS}
                values={audio.generativeFields}
                onChange={(generativeFields) => change('audio', { generativeFields })}
              />
            </SpaceBetween>
          ),
        },
      ]}
    />
  );
}
