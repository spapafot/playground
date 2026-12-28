import type { StyleAsset } from '../../applications-types';
import { ElementsPreview } from './ElementsPreview';
import { previewValues } from './preview-styles';
import type { PreviewPage } from './settings-view';
import { SignInPreview } from './SignInPreview';
import type { PreviewElement } from './style-fields';
import type { StyleMode } from './style-settings';
import type { StyleDraft } from './use-style-draft';

/** Drawn by Playground from the settings; the pages that the emulator serves do not use them. */
export function StylePreview({
  draft,
  mode,
  page = 'sign-in',
  elements,
  assets,
}: {
  draft: StyleDraft;
  mode: StyleMode;
  page?: PreviewPage;
  /** Of the open section; one without them has only the sign-in page. */
  elements?: readonly PreviewElement[];
  assets: readonly StyleAsset[];
}) {
  const values = previewValues(draft, mode, assets);
  return (
    <div className="style-preview__page">
      {page === 'elements' && elements ? (
        <ElementsPreview values={values} elements={elements} />
      ) : (
        <SignInPreview values={values} />
      )}
    </div>
  );
}
