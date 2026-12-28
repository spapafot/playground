import type { StyleSection } from './style-fields';
import { ALL_SECTIONS, DISPLAY_MODE_PATH, PAGE_BARS, QUICK_SETUP } from './style-sections';
import type { StyleMode } from './style-settings';
import type { StyleDraft } from './use-style-draft';

/** A section of the settings, or one of Playground's own without fields. */
export type SettingsSection = Pick<StyleSection, 'id' | 'title'>;

export const IMAGES_SECTION: SettingsSection = { id: 'images', title: 'Images' };
export const JSON_SECTION: SettingsSection = { id: 'json', title: 'JSON' };

export type PreviewPage = 'sign-in' | 'elements';

/** What the panel and the preview show. */
export interface SettingsView {
  section: SettingsSection;
  /** The chosen group of a section with several, such as "Secondary" of the buttons. */
  variant?: string;
  page: PreviewPage;
  /** The mode that the user chose; without one the preview follows the display mode. */
  mode?: StyleMode;
}

export const FIRST_VIEW: SettingsView = { section: QUICK_SETUP, page: 'sign-in' };

export function findSection({ id }: SettingsSection): StyleSection | undefined {
  return ALL_SECTIONS.find((section) => section.id === id);
}

/** Another section starts with the preview that suits it. */
export function openSection(view: SettingsView, section: SettingsSection): SettingsView {
  return {
    mode: view.mode,
    section,
    page: findSection(section)?.elements ? 'elements' : 'sign-in',
  };
}

/** The first one is shown until the user chooses another. */
export function shownVariant(
  section: StyleSection,
  chosen: string | undefined,
): string | undefined {
  const variants = section.groups.flatMap(({ variant }) => variant ?? []);
  return variants.find((variant) => variant === chosen) ?? variants[0];
}

const MODES: readonly StyleMode[] = ['light', 'dark'];

/** The header and the footer, while the style has them. */
export function shownPageBars(draft: StyleDraft): StyleSection[] {
  // Whether the style has a bar does not depend on the mode
  return PAGE_BARS.filter(({ shownWhen }) => draft.valueOf(shownWhen, 'light') === true).map(
    ({ section }) => section,
  );
}

export function shownMode(view: Pick<SettingsView, 'mode'>, draft: StyleDraft): StyleMode {
  if (view.mode) return view.mode;
  return draft.valueOf(DISPLAY_MODE_PATH, 'light') === 'DARK' ? 'dark' : 'light';
}

/** The current view when it shows an error, or else the first one that does. */
export function findErrorView(draft: StyleDraft, current: SettingsView): SettingsView | undefined {
  const views = ALL_SECTIONS.flatMap((section) =>
    section.groups.flatMap(({ variant, sets }) =>
      MODES.filter((mode) =>
        sets.some(({ fields }) => fields.some((field) => draft.errorOf(field, mode))),
      ).map((mode) => ({ ...openSection(current, section), variant, mode })),
    ),
  );
  const currentMode = shownMode(current, draft);
  const section = findSection(current.section);
  const currentVariant = section && shownVariant(section, current.variant);
  const isShown = (view: SettingsView & { mode: StyleMode }) =>
    view.section.id === current.section.id &&
    view.mode === currentMode &&
    // Fields without a variant are always there
    (!view.variant || view.variant === currentVariant);
  return views.some(isShown) ? current : views[0];
}
