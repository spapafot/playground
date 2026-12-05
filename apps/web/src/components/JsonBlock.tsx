import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';

import './json-block.css';

interface JsonBlockProps {
  text: string;
  /** Names the content for assistive technology and the copy feedback, e.g. "Access policy". */
  label: string;
  showCopyButton?: boolean;
}

/** Read-only monospace block for JSON and message bodies. Wraps and scrolls when long. */
export function JsonBlock({ text, label, showCopyButton = false }: JsonBlockProps) {
  return (
    <div className="playground-json-block">
      {showCopyButton && (
        <div className="playground-json-block-actions">
          <CopyToClipboard
            variant="icon"
            textToCopy={text}
            copyButtonAriaLabel={`Copy ${label}`}
            copySuccessText={`${label} copied`}
            copyErrorText={`Failed to copy ${label}`}
          />
        </div>
      )}
      <pre aria-label={label} tabIndex={0}>
        {text}
      </pre>
    </div>
  );
}
