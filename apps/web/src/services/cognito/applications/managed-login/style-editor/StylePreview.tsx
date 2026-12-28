import ButtonDropdown from '@cloudscape-design/components/button-dropdown';

import type { StyleAsset } from '../../applications-types';
import { ElementsPreview } from './ElementsPreview';
import { previewValues } from './preview-styles';
import type { PreviewPage } from './settings-view';
import { SignInPreview } from './SignInPreview';
import type { PreviewElement } from './style-fields';
import type { StyleMode } from './style-settings';
import type { StyleDraft } from './use-style-draft';

const PAGES: readonly { id: PreviewPage; text: string }[] = [
  { id: 'sign-in', text: 'Sign-in page' },
  { id: 'elements', text: 'Page elements' },
];
const MODES: readonly { id: StyleMode; text: string }[] = [
  { id: 'light', text: 'Light mode' },
  { id: 'dark', text: 'Dark mode' },
];

function options<Id extends string>(items: readonly { id: Id; text: string }[], shown: Id) {
  return items.map(({ id, text }) => ({
    id,
    text,
    itemType: 'checkbox' as const,
    checked: id === shown,
  }));
}

/** Drawn by Playground from the settings; the pages that the emulator serves do not use them. */
export function StylePreview({
  draft,
  mode,
  page,
  elements,
  assets,
  onModeChange,
  onPageChange,
}: {
  draft: StyleDraft;
  mode: StyleMode;
  page: PreviewPage;
  /** Of the open section; without them the page of the elements shows all. */
  elements?: readonly PreviewElement[];
  assets: readonly StyleAsset[];
  onModeChange: (mode: StyleMode) => void;
  onPageChange: (page: PreviewPage) => void;
}) {
  const values = previewValues(draft, mode, assets);

  function changeView(id: string): void {
    const chosenPage = PAGES.find((candidate) => candidate.id === id);
    const chosenMode = MODES.find((candidate) => candidate.id === id);
    if (chosenPage) onPageChange(chosenPage.id);
    if (chosenMode) onModeChange(chosenMode.id);
  }

  return (
    <div className="style-preview">
      <div className="style-preview__page">
        {page === 'sign-in' ? (
          <SignInPreview values={values} />
        ) : (
          <ElementsPreview values={values} elements={elements} />
        )}
      </div>
      <div className="style-preview__view">
        <ButtonDropdown
          expandToViewport
          items={[
            { text: 'Page', items: options(PAGES, page) },
            { text: 'Color mode', items: options(MODES, mode) },
          ]}
          onItemClick={({ detail }) => changeView(detail.id)}
        >
          Change view
        </ButtonDropdown>
      </div>
    </div>
  );
}
