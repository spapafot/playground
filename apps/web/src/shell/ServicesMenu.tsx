import { useId, useState } from 'react';
import { Link } from 'react-router-dom';

import type { ServiceCategory } from '../services/categories';
import { serviceRegistry } from '../services/registry';
import { findServicesInCategory, REGISTERED_CATEGORIES } from './service-categories';
import { useServicesMenu } from './services-menu-state';
import { useDismissablePopup } from './use-dismissable-popup';

const GRID_ICON_SIZE = 16;
const GRID_DOT_SIZE = 4;
const GRID_DOT_OFFSETS = [0, 6, 12];
const ALL_SERVICES_LABEL = 'All services';

/** Left panel selection: null is "All services". */
type MenuSelection = ServiceCategory | null;

interface CategoryButtonProps {
  label: string;
  isSelected: boolean;
  onSelect: () => void;
}

function CategoryButton({ label, isSelected, onSelect }: CategoryButtonProps) {
  return (
    <button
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

/** Two-panel services menu: categories on the left, the services of the category on the right. */
export function ServicesMenu() {
  const { isOpen, close, toggle } = useServicesMenu();
  const [selection, setSelection] = useState<MenuSelection>(null);
  const containerRef = useDismissablePopup<HTMLDivElement>(isOpen, close);
  const menuId = useId();

  const heading = selection ?? ALL_SERVICES_LABEL;
  const listedServices = selection ? findServicesInCategory(selection) : serviceRegistry;

  return (
    <div className="playground-services-menu" ref={containerRef}>
      <button
        type="button"
        className="playground-top-nav-button"
        aria-label="Services"
        aria-expanded={isOpen}
        aria-controls={menuId}
        onClick={toggle}
      >
        <GridIcon />
      </button>
      {isOpen && (
        <nav id={menuId} className="playground-services-menu-panel" aria-label="Services">
          <ul className="playground-services-menu-categories">
            <li>
              {/* Playground has no favorites or recents in this menu. */}
              <CategoryButton
                label={ALL_SERVICES_LABEL}
                isSelected={selection === null}
                onSelect={() => setSelection(null)}
              />
            </li>
            <li role="separator" className="playground-services-menu-divider" />
            {REGISTERED_CATEGORIES.map((category) => (
              <li key={category}>
                <CategoryButton
                  label={category}
                  isSelected={selection === category}
                  onSelect={() => setSelection(category)}
                />
              </li>
            ))}
          </ul>
          <div className="playground-services-menu-content">
            <div className="playground-services-menu-heading">
              {heading}
              <button
                type="button"
                className="playground-top-nav-button"
                aria-label="Close services menu"
                onClick={close}
              >
                <CloseIcon />
              </button>
            </div>
            <ul className="playground-services-menu-list" aria-label={heading}>
              {listedServices.map((service) => (
                <li key={service.id}>
                  <Link to={service.homePath} onClick={close}>
                    <span className="playground-services-menu-name">
                      {service.documentTitleName}
                    </span>
                    <span className="playground-services-menu-description">
                      {service.description}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      )}
    </div>
  );
}
