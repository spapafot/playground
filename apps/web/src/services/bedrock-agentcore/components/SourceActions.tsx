import Button from '@cloudscape-design/components/button';

import './source-actions.css';

interface SourceActionsProps {
  /** Where the entered image, file or folder is shown. Without it, "View" is disabled. */
  viewHref: string | undefined;
  viewLabel: string;
  browseText: string;
  onBrowse: () => void;
}

/** "View" and "Browse ..." beside a field that names an image, a file or a folder. */
export function SourceActions({ viewHref, viewLabel, browseText, onBrowse }: SourceActionsProps) {
  return (
    <div className="agentcore-source-actions">
      <Button
        formAction="none"
        iconName="external"
        iconAlign="right"
        ariaLabel={viewLabel}
        disabled={!viewHref}
        target="_blank"
        href={viewHref}
      >
        View
      </Button>
      <div className="agentcore-source-actions__divider" />
      <Button formAction="none" onClick={onBrowse}>
        {browseText}
      </Button>
    </div>
  );
}
