import Icon from '@cloudscape-design/components/icon';
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { ServiceIcon } from '../components/ServiceIcon';
import type { ServiceDefinition } from '../services/types';
import { readFavoriteServiceIds, setFavoriteService } from './favorite-services';
import { topFeatures, type SearchGroupId, type SearchOption } from './search-results';

const SERVICE_ICON_SIZE = 40;
const FEATURE_ICON_SIZE = 16;

/** The result that Enter opens, and what brought the highlight there. */
export interface SearchHighlight {
  key: string;
  /** The keyboard scrolls its result into view, and a category its whole group. */
  by: 'keyboard' | 'pointer' | 'category';
}

/** A group with the results that are listed at the moment. */
export interface ListedGroup {
  id: SearchGroupId;
  label: string;
  options: SearchOption[];
  hasMore: boolean;
}

interface ServiceSearchPanelProps {
  listboxId: string;
  groups: readonly ListedGroup[];
  activeKey: string | undefined;
  highlight: SearchHighlight | null;
  onHighlight: (highlight: SearchHighlight) => void;
  onShowMore: (groupId: SearchGroupId) => void;
  /** A link of the panel was followed in this tab. */
  onFollow: () => void;
}

/** The DOM id of a result, which the search box names as its active one. */
export function searchOptionId(listboxId: string, key: string): string {
  return `${listboxId}-${key.replace(/[^\w-]/g, '_')}`;
}

/** Whether the browser opens the link elsewhere, so the panel stays as it is. */
function opensElsewhere(event: MouseEvent): boolean {
  return event.ctrlKey || event.metaKey || event.shiftKey;
}

function FavoriteButton({ service }: { service: ServiceDefinition }) {
  const [isFavorite, setIsFavorite] = useState(() => readFavoriteServiceIds().includes(service.id));
  const name = service.documentTitleName;

  function toggle(): void {
    setIsFavorite(setFavoriteService(service.id, !isFavorite).includes(service.id));
  }

  return (
    <button
      type="button"
      className="playground-search-star"
      data-favorite={isFavorite}
      aria-label={isFavorite ? `Remove '${name}' from favorites` : `Add '${name}' to favorites`}
      onClick={toggle}
    >
      <Icon name={isFavorite ? 'star-filled' : 'star'} />
    </button>
  );
}

function TopFeatures({
  service,
  onFollow,
}: {
  service: ServiceDefinition;
  onFollow: (event: MouseEvent) => void;
}) {
  const features = topFeatures(service);
  if (features.length === 0) return null;
  return (
    <div className="playground-search-top-features">
      <h3>Top features</h3>
      <ul>
        {features.map(({ text, href }) => (
          <li key={href}>
            <Link to={href} className="playground-search-link" onClick={onFollow}>
              {text}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface ResultCardProps {
  id: string;
  option: SearchOption;
  isActive: boolean;
  /** The user went to the card; the first result is active before that. */
  isHighlighted: boolean;
  onFollow: (event: MouseEvent) => void;
}

function ServiceCard({ id, option, isActive, isHighlighted, onFollow }: ResultCardProps) {
  return (
    <>
      <div className="playground-search-service">
        <Link
          id={id}
          to={option.path}
          role="option"
          aria-selected={isActive}
          tabIndex={-1}
          className="playground-search-option playground-search-service-link"
          onClick={onFollow}
        >
          <ServiceIcon icon={option.service.icon} size={SERVICE_ICON_SIZE} />
          <span className="playground-search-service-text">
            <span className="playground-search-name">{option.name}</span>
            <span className="playground-search-description">{option.description}</span>
          </span>
        </Link>
        <FavoriteButton service={option.service} />
      </div>
      {isHighlighted && <TopFeatures service={option.service} onFollow={onFollow} />}
    </>
  );
}

function FeatureCard({ id, option, isActive, onFollow }: ResultCardProps) {
  return (
    <Link
      id={id}
      to={option.path}
      role="option"
      aria-selected={isActive}
      tabIndex={-1}
      className="playground-search-option"
      onClick={onFollow}
    >
      <span className="playground-search-name">{option.name}</span>
      <span className="playground-search-feature-service">
        <ServiceIcon icon={option.service.icon} size={FEATURE_ICON_SIZE} />
        {option.description}
      </span>
    </Link>
  );
}

/** The results below the search box: the categories on the left, the results in cards. */
export function ServiceSearchPanel({
  listboxId,
  groups,
  activeKey,
  highlight,
  onHighlight,
  onShowMore,
  onFollow,
}: ServiceSearchPanelProps) {
  const resultsRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<string>(null);
  const activeGroup =
    groups.find(({ options }) => options.some(({ key }) => key === activeKey)) ?? groups[0];

  useEffect(() => {
    if (!highlight || highlight.by === 'pointer') return;
    const card = document
      .getElementById(searchOptionId(listboxId, highlight.key))
      ?.closest<HTMLElement>('.playground-search-card');
    const group = card?.closest<HTMLElement>('.playground-search-group');
    if (highlight.by === 'category' && resultsRef.current && group) {
      resultsRef.current.scrollTop = group.offsetTop;
    } else {
      card?.scrollIntoView({ block: 'nearest' });
    }
  }, [highlight, listboxId]);

  function follow(event: MouseEvent): void {
    if (!opensElsewhere(event)) onFollow();
  }

  /** Results that scroll under a resting pointer must not take the highlight from the keyboard. */
  function highlightAtPointer(event: MouseEvent, key: string): void {
    const position = `${event.clientX},${event.clientY}`;
    if (pointerRef.current === position) return;
    pointerRef.current = position;
    if (key !== highlight?.key) onHighlight({ key, by: 'pointer' });
  }

  function renderCard(group: ListedGroup, option: SearchOption): ReactNode {
    const isActive = option.key === activeKey;
    const isHighlighted = option.key === highlight?.key;
    const Card = group.id === 'services' ? ServiceCard : FeatureCard;
    return (
      <div
        key={option.key}
        className="playground-search-card"
        data-active={isActive}
        onMouseMove={(event) => highlightAtPointer(event, option.key)}
        onFocus={() => {
          if (!isHighlighted) onHighlight({ key: option.key, by: 'pointer' });
        }}
      >
        <Card
          id={searchOptionId(listboxId, option.key)}
          option={option}
          isActive={isActive}
          isHighlighted={isHighlighted}
          onFollow={follow}
        />
      </div>
    );
  }

  return (
    // A press of the mouse leaves the focus in the search box, so the arrow keys keep working
    <div className="playground-search-panel" onMouseDown={(event) => event.preventDefault()}>
      {groups.length > 0 && (
        <nav className="playground-search-categories" aria-label="Search result categories">
          <ul>
            {groups.map(({ id, label, options }) => (
              <li key={id}>
                <button
                  type="button"
                  aria-current={id === activeGroup?.id ? 'true' : undefined}
                  onClick={() => {
                    const first = options[0];
                    if (first) onHighlight({ key: first.key, by: 'category' });
                  }}
                >
                  {label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <div className="playground-search-results" ref={resultsRef}>
        {groups.length === 0 && <p>No matching services or features</p>}
        {groups.map((group) => (
          <section key={group.id} className="playground-search-group" aria-label={group.label}>
            <div className="playground-search-group-heading">
              <h2>{group.label}</h2>
              {group.hasMore && (
                <button
                  type="button"
                  className="playground-search-link"
                  aria-label={`Show more ${group.label} results`}
                  onClick={() => onShowMore(group.id)}
                >
                  Show more
                </button>
              )}
            </div>
            {group.options.map((option) => renderCard(group, option))}
          </section>
        ))}
      </div>
      {/* The cards hold more than a result (the star, the top features), which a listbox must not */}
      <div id={listboxId} role="listbox" aria-label="Search results">
        {groups.map(({ id, label, options }) => (
          <div
            key={id}
            role="group"
            aria-label={label}
            aria-owns={options.map(({ key }) => searchOptionId(listboxId, key)).join(' ')}
          />
        ))}
      </div>
    </div>
  );
}
