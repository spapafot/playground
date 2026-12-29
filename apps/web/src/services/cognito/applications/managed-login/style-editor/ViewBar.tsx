import Button from '@cloudscape-design/components/button';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import type { PreviewPage } from './settings-view';
import type { StyleMode } from './style-settings';

/** "Change view": what the preview shows. */
export function ViewBar({
  mode,
  page,
  hasElements,
  onModeChange,
  onPageChange,
}: {
  mode: StyleMode;
  page: PreviewPage;
  /** Whether the open section has a preview of its own beside the page. */
  hasElements: boolean;
  onModeChange: (mode: StyleMode) => void;
  onPageChange: (page: PreviewPage) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  if (!isOpen) {
    return (
      <div className="style-preview__view">
        <Button formAction="none" iconName="view-full" onClick={() => setIsOpen(true)}>
          Change view
        </Button>
      </div>
    );
  }
  return (
    <div className="style-preview__view style-view-bar" role="group" aria-label="Change view">
      <Toggle
        checked={mode === 'dark'}
        onChange={({ detail }) => onModeChange(detail.checked ? 'dark' : 'light')}
      >
        Dark
      </Toggle>
      <Toggle
        checked={page === 'sign-in' || !hasElements}
        disabled={!hasElements}
        onChange={({ detail }) => onPageChange(detail.checked ? 'sign-in' : 'elements')}
      >
        Page
      </Toggle>
      <Button
        variant="icon"
        iconName="angle-right"
        formAction="none"
        ariaLabel="Close the view options"
        onClick={() => setIsOpen(false)}
      />
    </div>
  );
}
