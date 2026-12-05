import Box from '@cloudscape-design/components/box';
import { type KeyboardEvent, type ReactNode, useRef } from 'react';

import './model-selector.css';

export interface SelectionListItem {
  id: string;
  /** The option's accessible name. */
  label: string;
  content: ReactNode;
}

interface SelectionListProps {
  items: readonly SelectionListItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** The id of the column heading that names the list. */
  ariaLabelledby: string;
  emptyText: string;
}

const NEXT_KEYS = new Set(['ArrowDown', 'ArrowRight']);
const PREVIOUS_KEYS = new Set(['ArrowUp', 'ArrowLeft']);

/**
 * The bordered single-select list of the console's "Select model" columns: a listbox whose
 * options select on click, and the arrow keys move the selection like a radio group.
 */
export function SelectionList({
  items,
  selectedId,
  onSelect,
  ariaLabelledby,
  emptyText,
}: SelectionListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const selectedIndex = items.findIndex((item) => item.id === selectedId);
  const focusableIndex = selectedIndex === -1 ? 0 : selectedIndex;

  function selectAt(index: number): void {
    const item = items[index];
    if (!item) return;
    onSelect(item.id);
    listRef.current?.querySelectorAll<HTMLElement>('[role="option"]')[index]?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>, index: number): void {
    if (NEXT_KEYS.has(event.key)) selectAt(Math.min(index + 1, items.length - 1));
    else if (PREVIOUS_KEYS.has(event.key)) selectAt(Math.max(index - 1, 0));
    else if (event.key === 'Home') selectAt(0);
    else if (event.key === 'End') selectAt(items.length - 1);
    else if (event.key === 'Enter' || event.key === ' ') selectAt(index);
    else return;
    event.preventDefault();
  }

  return (
    <div
      ref={listRef}
      role="listbox"
      aria-labelledby={ariaLabelledby}
      className="bedrock-selection-list"
    >
      {items.length === 0 ? (
        <div className="bedrock-selection-list__empty">
          <Box color="text-body-secondary" fontSize="body-s">
            <i>{emptyText}</i>
          </Box>
        </div>
      ) : (
        items.map((item, index) => (
          <div
            key={item.id}
            role="option"
            aria-label={item.label}
            aria-selected={item.id === selectedId}
            tabIndex={index === focusableIndex ? 0 : -1}
            className="bedrock-selection-list__option"
            onClick={() => onSelect(item.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            {item.content}
          </div>
        ))
      )}
    </div>
  );
}
