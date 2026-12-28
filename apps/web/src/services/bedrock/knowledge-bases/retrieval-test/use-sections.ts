import { useState } from 'react';

const COMMON_SECTIONS = [
  'api',
  'generation-prompt',
  'generation-parameters',
  'orchestration-prompt',
  'orchestration-parameters',
];
const KNOWLEDGE_BASE_SECTIONS = [
  'knowledge-base',
  'source-chunks',
  'search-type',
  'metadata-filters',
] as const;

type KnowledgeBaseSectionName = (typeof KNOWLEDGE_BASE_SECTIONS)[number];

export function knowledgeBaseSection(id: string, name: KnowledgeBaseSectionName): string {
  return `${id}/${name}`;
}

export interface Sections {
  isOpen: (section: string) => boolean;
  isAnyOpen: boolean;
  setOpen: (section: string, isOpen: boolean) => void;
  openAll: () => void;
  closeAll: () => void;
}

/**
 * Which sections of the Configurations are open. The console opens the page with the sections
 * inside a Knowledge Base closed.
 */
export function useSections(knowledgeBaseIds: readonly string[]): Sections {
  const [openSections, setOpenSections] = useState<readonly string[]>([
    ...COMMON_SECTIONS,
    ...knowledgeBaseIds.map((id) => knowledgeBaseSection(id, 'knowledge-base')),
  ]);
  const allSections = [
    ...COMMON_SECTIONS,
    ...knowledgeBaseIds.flatMap((id) =>
      KNOWLEDGE_BASE_SECTIONS.map((name) => knowledgeBaseSection(id, name)),
    ),
  ];
  return {
    isOpen: (section) => openSections.includes(section),
    // The sections of a Knowledge Base that was removed don't count
    isAnyOpen: openSections.some((section) => allSections.includes(section)),
    setOpen: (section, isOpen) =>
      setOpenSections((current) => {
        const others = current.filter((openSection) => openSection !== section);
        return isOpen ? [...others, section] : others;
      }),
    openAll: () => setOpenSections(allSections),
    closeAll: () => setOpenSections([]),
  };
}
