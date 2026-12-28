import { useState } from 'react';

export const SECTION_IDS = [
  'api',
  'knowledge-base',
  'source-chunks',
  'search-type',
  'metadata-filters',
  'generation-prompt',
  'generation-parameters',
  'orchestration-prompt',
  'orchestration-parameters',
] as const;

export type SectionId = (typeof SECTION_IDS)[number];

/** The console opens the page with the sections of one Knowledge Base closed. */
const OPEN_AT_FIRST: readonly SectionId[] = [
  'api',
  'knowledge-base',
  'generation-prompt',
  'generation-parameters',
  'orchestration-prompt',
  'orchestration-parameters',
];

export interface Sections {
  isOpen: (id: SectionId) => boolean;
  isAnyOpen: boolean;
  setOpen: (id: SectionId, isOpen: boolean) => void;
  openAll: () => void;
  closeAll: () => void;
}

/** Which sections of the Configurations are open. */
export function useSections(): Sections {
  const [openIds, setOpenIds] = useState<readonly SectionId[]>(OPEN_AT_FIRST);
  return {
    isOpen: (id) => openIds.includes(id),
    isAnyOpen: openIds.length > 0,
    setOpen: (id, isOpen) =>
      setOpenIds((current) => {
        const others = current.filter((openId) => openId !== id);
        return isOpen ? [...others, id] : others;
      }),
    openAll: () => setOpenIds(SECTION_IDS),
    closeAll: () => setOpenIds([]),
  };
}
