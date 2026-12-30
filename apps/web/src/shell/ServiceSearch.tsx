import Icon from '@cloudscape-design/components/icon';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';

import { searchGroups, type SearchGroup, type SearchGroupId } from './search-results';
import { useServicesMenu } from './services-menu-state';
import {
  searchOptionId,
  ServiceSearchPanel,
  type ListedGroup,
  type SearchHighlight,
} from './ServiceSearchPanel';
import { useDismissablePopup } from './use-dismissable-popup';

/** How many results of a group show at first, as in the console. */
const FIRST_COUNT = 3;
/** Keeps the list short for a text that matches almost every page, such as one letter. */
const MORE_COUNT = 20;
const FIRST_COUNTS: Readonly<Record<SearchGroupId, number>> = {
  services: FIRST_COUNT,
  features: FIRST_COUNT,
};

const SHORTCUT_HINT = navigator.userAgent.includes('Mac') ? '[Option+S]' : '[Alt+S]';

function isSearchShortcut(event: KeyboardEvent): boolean {
  // The code of the key: with Option, a Mac reports another character
  return (
    event.altKey && event.code === 'KeyS' && !event.ctrlKey && !event.metaKey && !event.shiftKey
  );
}

function isInDialog(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[aria-modal="true"]') !== null;
}

function describeCount(groups: readonly SearchGroup[], id: SearchGroupId, noun: string): string {
  const count = groups.find((group) => group.id === id)?.options.length ?? 0;
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/** For screen readers, which do not see the panel change with the typed text. */
function describeResults(groups: readonly SearchGroup[]): string {
  if (groups.length === 0) return 'No matching services or features';
  const services = describeCount(groups, 'services', 'service');
  return `${services} and ${describeCount(groups, 'features', 'feature')} found`;
}

/** Search of the top bar: services, and the pages of their side navigations. */
export function ServiceSearch() {
  const [searchText, setSearchText] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [listedCounts, setListedCounts] = useState(FIRST_COUNTS);
  const [highlight, setHighlight] = useState<SearchHighlight | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const { close: closeServicesMenu } = useServicesMenu();

  const isSearching = searchText.trim() !== '';
  const groups = searchGroups(searchText);
  const listedGroups: ListedGroup[] = groups.map(({ id, label, options }) => {
    // Without a text the panel is the list of all services
    const count = isSearching ? listedCounts[id] : options.length;
    return { id, label, options: options.slice(0, count), hasMore: options.length > count };
  });
  const listedOptions = listedGroups.flatMap(({ options }) => options);
  const activeOption =
    listedOptions.find(({ key }) => key === highlight?.key) ??
    (isSearching ? listedOptions[0] : undefined);

  const resetResults = useCallback(() => {
    setHighlight(null);
    setListedCounts(FIRST_COUNTS);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
    resetResults();
  }, [resetResults]);

  const open = useCallback(() => {
    closeServicesMenu();
    setIsOpen(true);
  }, [closeServicesMenu]);

  const containerRef = useDismissablePopup<HTMLDivElement>(isOpen, close);

  useEffect(() => {
    function openOnShortcut(event: KeyboardEvent): void {
      if (!isSearchShortcut(event) || isInDialog(event.target)) return;
      event.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
      open();
    }
    document.addEventListener('keydown', openOnShortcut);
    return () => document.removeEventListener('keydown', openOnShortcut);
  }, [open]);

  function changeText(text: string): void {
    setSearchText(text);
    resetResults();
    open();
  }

  function clearText(): void {
    setSearchText('');
    resetResults();
    inputRef.current?.focus();
  }

  /** The focus stays in the search box, also when a link of the panel had it. */
  function leavePanel(): void {
    clearText();
    close();
  }

  /** Without the focus the keyboard of a phone goes away too. */
  function cancel(): void {
    setSearchText('');
    close();
  }

  function moveHighlight(step: 1 | -1): void {
    const current = listedOptions.findIndex(({ key }) => key === activeOption?.key);
    const next = current === -1 && step === -1 ? -1 : current + step;
    const option = listedOptions.at(next % listedOptions.length);
    if (option) setHighlight({ key: option.key, by: 'keyboard' });
  }

  function showMore(groupId: SearchGroupId): void {
    const count = listedCounts[groupId];
    const firstNew = groups.find(({ id }) => id === groupId)?.options[count];
    setListedCounts({ ...listedCounts, [groupId]: count + MORE_COUNT });
    if (firstNew) setHighlight({ key: firstNew.key, by: 'keyboard' });
    // The button goes away with the last results
    inputRef.current?.focus();
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>): void {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (isOpen) moveHighlight(event.key === 'ArrowDown' ? 1 : -1);
      else open();
    } else if (event.key === 'Enter' && activeOption) {
      event.preventDefault();
      // As a click does, so that a page with unsaved input can ask first
      document.getElementById(searchOptionId(listboxId, activeOption.key))?.click();
    } else if (event.key === 'Escape' && !isOpen) {
      setSearchText('');
    }
  }

  function closeOnFocusOutside(event: FocusEvent<HTMLDivElement>): void {
    const target = event.relatedTarget;
    if (isOpen && target && !event.currentTarget.contains(target)) close();
  }

  return (
    <div
      ref={containerRef}
      className="playground-search"
      data-open={isOpen}
      onBlur={closeOnFocusOutside}
    >
      <div className="playground-search-box">
        <span className="playground-search-icon">
          <Icon name="search" />
        </span>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Search services and features"
          aria-autocomplete="list"
          aria-keyshortcuts="Alt+S"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listboxId : undefined}
          aria-activedescendant={
            isOpen && activeOption ? searchOptionId(listboxId, activeOption.key) : undefined
          }
          autoComplete="off"
          spellCheck={false}
          placeholder="Search"
          value={searchText}
          onChange={(event) => changeText(event.target.value)}
          onClick={open}
          onKeyDown={handleKeyDown}
        />
        {searchText ? (
          <button
            type="button"
            className="playground-search-clear"
            aria-label="Clear"
            onClick={clearText}
          >
            <Icon name="close" />
          </button>
        ) : (
          <span className="playground-search-hint" aria-hidden="true">
            {SHORTCUT_HINT}
          </span>
        )}
      </div>
      {isOpen && (
        <button type="button" className="playground-search-cancel" onClick={cancel}>
          Cancel
        </button>
      )}
      {isOpen && (
        <ServiceSearchPanel
          listboxId={listboxId}
          groups={listedGroups}
          activeKey={activeOption?.key}
          highlight={highlight}
          onHighlight={setHighlight}
          onShowMore={showMore}
          onFollow={leavePanel}
        />
      )}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="playground-visually-hidden"
      >
        {isOpen && isSearching ? describeResults(groups) : ''}
      </div>
    </div>
  );
}
