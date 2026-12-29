import { useMemo } from 'react';

import './template-view.css';
import { highlightTemplate } from '../template-highlight';

interface TemplateViewProps {
  body: string;
  /** Names the text for assistive technology. */
  label: string;
}

/** A template or another JSON text as it is, with line numbers. */
export function TemplateView({ body, label }: TemplateViewProps) {
  const lines = useMemo(() => highlightTemplate(body), [body]);
  return (
    <div className="cloudformation-template" role="region" aria-label={label} tabIndex={0}>
      <ol>
        {lines.map((tokens, lineIndex) => (
          <li key={lineIndex}>
            {tokens.map(({ kind, text }, tokenIndex) =>
              kind === 'plain' ? (
                text
              ) : (
                <span key={tokenIndex} className={`cloudformation-template-${kind}`}>
                  {text}
                </span>
              ),
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
