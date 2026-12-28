import Box from '@cloudscape-design/components/box';
import Cards from '@cloudscape-design/components/cards';
import Grid from '@cloudscape-design/components/grid';
import Modal from '@cloudscape-design/components/modal';
import SideNavigation, {
  type SideNavigationProps,
} from '@cloudscape-design/components/side-navigation';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { SectionPicture } from './SectionPicture';
import { IMAGES_SECTION, JSON_SECTION, type SettingsSection } from './settings-view';
import type { StyleSection } from './style-fields';
import { COMPONENTS, FOUNDATION, QUICK_SETUP } from './style-sections';

type MenuPage = 'foundation' | 'components';

const PLACEHOLDERS: Readonly<Record<MenuPage, string>> = {
  foundation: 'Find foundation settings',
  components: 'Find components',
};
const toHref = (id: string) => `#${id}`;
const link = (id: string, text: string): SideNavigationProps.Link => ({
  type: 'link',
  text,
  href: toHref(id),
});
const ITEMS: SideNavigationProps.Item[] = [
  link('foundation', 'Foundation'),
  link('components', 'Components'),
  link(QUICK_SETUP.id, QUICK_SETUP.title),
  { type: 'divider' },
  link(IMAGES_SECTION.id, IMAGES_SECTION.title),
  link(JSON_SECTION.id, JSON_SECTION.title),
];
const WITHOUT_CARDS: readonly SettingsSection[] = [QUICK_SETUP, IMAGES_SECTION, JSON_SECTION];

const CARD_DEFINITION = {
  header: (section: StyleSection) => section.title,
  sections: [
    { id: 'picture', content: ({ id }: StyleSection) => <SectionPicture sectionId={id} /> },
    { id: 'description', content: ({ description }: StyleSection) => description },
  ],
};
const CARDS_PER_ROW = [
  { cards: 1 },
  { minWidth: 480, cards: 2 },
  { minWidth: 720, cards: 3 },
  { minWidth: 960, cards: 4 },
];

function matches({ title, description }: StyleSection, text: string): boolean {
  return `${title} ${description}`.toLowerCase().includes(text.trim().toLowerCase());
}

/** All sections of the editor. "Images" and "JSON" are Playground's own. */
export function SettingsMenu({
  current,
  pageBars,
  onChoose,
  onDismiss,
}: {
  current: SettingsSection;
  /** The header and the footer, while the style has them. */
  pageBars: readonly StyleSection[];
  onChoose: (section: SettingsSection) => void;
  onDismiss: () => void;
}) {
  const components = [...COMPONENTS, ...pageBars];
  const [page, setPage] = useState<MenuPage>(
    components.some(({ id }) => id === current.id) ? 'components' : 'foundation',
  );
  const [filterText, setFilterText] = useState('');
  const sections = page === 'components' ? components : FOUNDATION;

  function follow(href: string): void {
    const section = WITHOUT_CARDS.find(({ id }) => toHref(id) === href);
    if (section) {
      onChoose(section);
      return;
    }
    setPage(href === toHref('components') ? 'components' : 'foundation');
    setFilterText('');
  }

  return (
    <Modal
      visible
      size="max"
      header="Settings menu"
      closeAriaLabel="Close settings menu"
      onDismiss={onDismiss}
    >
      <Grid
        gridDefinition={[
          { colspan: { default: 12, s: 3, l: 2 } },
          { colspan: { default: 12, s: 9, l: 10 } },
        ]}
      >
        <SideNavigation
          activeHref={toHref(page)}
          items={ITEMS}
          onFollow={(event) => {
            event.preventDefault();
            follow(event.detail.href);
          }}
        />
        <Cards
          items={sections.filter((section) => matches(section, filterText))}
          cardDefinition={CARD_DEFINITION}
          cardsPerRow={CARDS_PER_ROW}
          trackBy="id"
          selectionType="single"
          entireCardClickable
          selectedItems={[]}
          ariaLabels={{
            selectionGroupLabel: 'Open',
            itemSelectionLabel: (_selection, { title }) => title,
          }}
          filter={
            <TextFilter
              filteringText={filterText}
              filteringPlaceholder={PLACEHOLDERS[page]}
              filteringAriaLabel={PLACEHOLDERS[page]}
              filteringClearAriaLabel="Clear"
              onChange={({ detail }) => setFilterText(detail.filteringText)}
            />
          }
          empty={
            <Box textAlign="center" color="text-body-secondary">
              No settings match.
            </Box>
          }
          onSelectionChange={({ detail }) => {
            const [section] = detail.selectedItems;
            if (section) onChoose(section);
          }}
        />
      </Grid>
    </Modal>
  );
}
