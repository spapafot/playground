import FileUpload from '@cloudscape-design/components/file-upload';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../../../components/dialog-failure';
import { FormModal } from '../../../../../components/FormModal';
import { useNotifications } from '../../../../../shell/notifications';
import { FILE_UPLOAD_STRINGS } from '../../../file-upload-strings';
import { useSetStyleImage } from '../../applications-queries';
import type { StyleAssetKey } from '../../applications-types';
import {
  assetExtension,
  assetKey,
  assetLabel,
  COLOR_MODE_LABELS,
  findCategory,
  validateImage,
} from './style-assets';

const COLOR_MODE_OPTIONS = ['LIGHT', 'DARK'].map((value) => ({
  value,
  label: COLOR_MODE_LABELS[value],
}));

/** Uploads or replaces one image of a style. Mount it only while it is open. */
export function UploadImageModal({
  poolId,
  styleId,
  images,
  initial,
  onDismiss,
}: {
  poolId: string;
  styleId: string;
  /** The images that a style can have, one entry per color mode. */
  images: readonly StyleAssetKey[];
  initial: StyleAssetKey;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const setImage = useSetStyleImage(poolId, styleId);
  const [key, setKey] = useState<StyleAssetKey>(initial);
  const [file, setFile] = useState<File | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const fileError = hasSubmitted || file ? validateImage(file, key.category) : undefined;
  const extensions = findCategory(key.category)?.extensions ?? [];

  // One entry per image: the color mode has a field of its own
  const imageOptions = [
    ...new Map(
      images.map((image) => [
        assetKey({ ...image, colorMode: '' }),
        { value: assetKey({ ...image, colorMode: '' }), label: assetLabel(image) },
      ]),
    ).values(),
  ];
  const selectedImage = assetKey({ ...key, colorMode: '' });

  function chooseImage(value: string | undefined): void {
    const image = images.find((candidate) => assetKey({ ...candidate, colorMode: '' }) === value);
    if (!image) return;
    setKey({
      category: image.category,
      resourceId: image.resourceId,
      colorMode: key.colorMode,
    });
  }

  function save(): void {
    setHasSubmitted(true);
    if (!file || validateImage(file, key.category)) return;
    setImage.mutate(
      { ...key, extension: assetExtension(file.name), file },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `${assetLabel(key)} uploaded.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Upload image"
      saveLabel="Upload"
      saving={setImage.isPending}
      error={dialogFailure(setImage.error, 'Failed to upload the image')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Image">
          <Select
            selectedOption={imageOptions.find((option) => option.value === selectedImage) ?? null}
            options={imageOptions}
            onChange={({ detail }) => chooseImage(detail.selectedOption.value)}
          />
        </FormField>
        <FormField label="Color mode">
          <Select
            selectedOption={{ value: key.colorMode, label: COLOR_MODE_LABELS[key.colorMode] }}
            options={COLOR_MODE_OPTIONS}
            onChange={({ detail }) =>
              setKey({ ...key, colorMode: detail.selectedOption.value ?? key.colorMode })
            }
          />
        </FormField>
        <FormField
          label="File"
          constraintText={`Up to 1 MB. File types: ${extensions.join(', ')}.`}
          errorText={fileError}
        >
          <FileUpload
            value={file ? [file] : []}
            accept={extensions.map((extension) => `.${extension}`).join(',')}
            showFileSize
            i18nStrings={FILE_UPLOAD_STRINGS}
            onChange={({ detail }) => setFile(detail.value[0] ?? null)}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
