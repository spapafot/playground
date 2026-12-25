import { useId, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router-dom';

import { readRecentlyVisitedServiceIds } from '../pages/dashboard/recently-visited';
import { findServiceById, serviceRegistry } from '../services/registry';
import type { ServiceDefinition } from '../services/types';
import { readFavoriteServiceIds, setFavoriteService } from './favorite-services';
import { findServicesInCategory, REGISTERED_CATEGORIES } from './service-categories';
import { useServicesMenu, type ServicesMenuSection } from './services-menu-state';
import { focusPopupTrigger, useDismissablePopup } from './use-dismissable-popup';

const GRID_ICON_SIZE = 16;
const GRID_DOT_SIZE = 4;
const GRID_DOT_OFFSETS = [0, 6, 12];
const STAR_ICON_SIZE = 12;

const RECENTLY_VISITED_LABEL = 'Recently visited';
const FAVORITES_LABEL = 'Favorites';
const ALL_SERVICES_LABEL = 'All services';

interface MenuSection {
  id: ServicesMenuSection;
  label: string;
}

/** The entries above the categories. */
const TOP_SECTIONS: readonly MenuSection[] = [
  { id: 'recentlyVisited', label: RECENTLY_VISITED_LABEL },
  { id: 'favorites', label: FAVORITES_LABEL },
  { id: 'allServices', label: ALL_SERVICES_LABEL },
];
const CATEGORY_SECTIONS: readonly MenuSection[] = REGISTERED_CATEGORIES.map((category) => ({
  id: category,
  label: category,
}));

const EMPTY_TEXTS: Partial<Record<ServicesMenuSection, string>> = {
  recentlyVisited: 'No recently visited services. Services you open will be listed here.',
  favorites: 'No favorites. Choose the star next to a service to add it here.',
};

interface SectionButtonProps {
  label: string;
  isSelected: boolean;
  onSelect: () => void;
  buttonRef?: RefObject<HTMLButtonElement | null> | undefined;
}

function SectionButton({ label, isSelected, onSelect, buttonRef }: SectionButtonProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className="playground-services-menu-category"
      aria-current={isSelected ? 'true' : undefined}
      onClick={onSelect}
    >
      {label}
    </button>
  );
}

function GridIcon() {
  return (
    <svg
      width={GRID_ICON_SIZE}
      height={GRID_ICON_SIZE}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {GRID_DOT_OFFSETS.flatMap((y) =>
        GRID_DOT_OFFSETS.map((x) => (
          <rect key={`${x}-${y}`} x={x} y={y} width={GRID_DOT_SIZE} height={GRID_DOT_SIZE} rx="1" />
        )),
      )}
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      width={GRID_ICON_SIZE}
      height={GRID_ICON_SIZE}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3 3l10 10M13 3L3 13" />
    </svg>
  );
}

function StarIcon({ isFilled }: { isFilled: boolean }) {
  return (
    <svg
      width={STAR_ICON_SIZE}
      height={STAR_ICON_SIZE}
      viewBox="0 0 16 16"
      fill={isFilled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M8 1.2l2.1 4.4 4.7.6-3.5 3.3.9 4.8L8 12l-4.2 2.3.9-4.8L1.2 6.2l4.7-.6z" />
    </svg>
  );
}

interface ServiceItemProps {
  service: ServiceDefinition;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onFollow: () => void;
}

function ServiceItem({ service, isFavorite, onToggleFavorite, onFollow }: ServiceItemProps) {
  const name = service.documentTitleName;
  return (
    <li className="playground-services-menu-item">
      <button
        type="button"
        className="playground-services-menu-star"
        data-favorite={isFavorite}
        aria-label={isFavorite ? `Remove "${name}" from favorites` : `Add "${name}" to favorites`}
        onClick={onToggleFavorite}
      >
        <StarIcon isFilled={isFavorite} />
      </button>
      <Link to={service.homePath} onClick={onFollow}>
        <span className="playground-services-menu-name">{name}</span>
        <span className="playground-services-menu-description">{service.description}</span>
      </Link>
    </li>
  );
}

function findServices(serviceIds: readonly string[]): ServiceDefinition[] {
  return serviceIds.map(findServiceById).filter((service) => service !== undefined);
}

function listServices(
  section: ServicesMenuSection,
  recentServiceIds: readonly string[],
  favoriteServiceIds: readonly string[],
): ServiceDefinition[] {
  switch (section) {
    case 'recentlyVisited':
      return findServices(recentServiceIds);
    case 'favorites':
      return findServices(favoriteServiceIds);
    case 'allServices':
      return serviceRegistry;
    default:
      return findServicesInCategory(section);
  }
}

interface ServicesMenuPanelProps {
  panelId: string;
  onClose: () => void;
}

/** The open menu: sections on the left, the services of the chosen one on the right. */
function ServicesMenuPanel({ panelId, onClose }: ServicesMenuPanelProps) {
  const { initialSection } = useServicesMenu();
  const [section, setSection] = useState(initialSection);
  // Read when the menu opens: opening a service closes it, so the order never changes in view
  const [recentServiceIds] = useState(readRecentlyVisitedServiceIds);
  const [favoriteServiceIds, setFavoriteServiceIds] = useState(readFavoriteServiceIds);
  const favoritesButtonRef = useRef<HTMLButtonElement>(null);

  const heading = [...TOP_SECTIONS, ...CATEGORY_SECTIONS].find(({ id }) => id === section)?.label;
  const services = listServices(section, recentServiceIds, favoriteServiceIds);

  function toggleFavorite(serviceId: string): void {
    const isFavorite = favoriteServiceIds.includes(serviceId);
    setFavoriteServiceIds(setFavoriteService(serviceId, !isFavorite));
    if (section === 'favorites') {
      // The row goes away together with the star that had the focus
      favoritesButtonRef.current?.focus();
    }
  }

  function renderSection({ id, label }: MenuSection) {
    return (
      <li key={id}>
        <SectionButton
          label={label}
          isSelected={section === id}
          onSelect={() => setSection(id)}
          buttonRef={id === 'favorites' ? favoritesButtonRef : undefined}
        />
      </li>
    );
  }

  return (
    <nav id={panelId} className="playground-services-menu-panel" aria-label="Services">
      <ul className="playground-services-menu-categories">
        {TOP_SECTIONS.map(renderSection)}
        <li role="separator" className="playground-services-menu-divider" />
        {CATEGORY_SECTIONS.map(renderSection)}
      </ul>
      <div className="playground-services-menu-content">
        <div className="playground-services-menu-heading">
          {heading}
          <button
            type="button"
            className="playground-top-nav-button"
            aria-label="Close services menu"
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        </div>
        {services.length === 0 ? (
          <p className="playground-services-menu-empty">{EMPTY_TEXTS[section]}</p>
        ) : (
          <ul className="playground-services-menu-list" aria-label={heading}>
            {services.map((service) => (
              <ServiceItem
                key={service.id}
                service={service}
                isFavorite={favoriteServiceIds.includes(service.id)}
                onToggleFavorite={() => toggleFavorite(service.id)}
                onFollow={onClose}
              />
            ))}
          </ul>
        )}
      </div>
    </nav>
  );
}

/** Services button of the top bar with its two-panel menu. */
export function ServicesMenu() {
  const { isOpen, close, toggle } = useServicesMenu();
  const containerRef = useDismissablePopup<HTMLDivElement>(isOpen, close);
  const panelId = useId();

  // The close button and a followed link go away with the menu, and the focus would go with them
  function closeFromInside(): void {
    focusPopupTrigger(containerRef.current);
    close();
  }

  return (
    <div className="playground-services-menu" ref={containerRef}>
      <button
        type="button"
        className="playground-top-nav-button"
        aria-label="Services"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={toggle}
      >
        <GridIcon />
      </button>
      {isOpen && <ServicesMenuPanel panelId={panelId} onClose={closeFromInside} />}
    </div>
  );
}
