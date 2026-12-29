import { splitVariables } from './prompt-form';
import './prompt-text.css';

/** The text of a message with its {{variables}} marked. */
export function PromptText({ text, label }: { text: string; label: string }) {
  return (
    <div className="prompt-text" role="group" aria-label={label}>
      {splitVariables(text).map(({ content, isVariable }, index) =>
        isVariable ? (
          <span key={index} className="prompt-text__variable">
            {content}
          </span>
        ) : (
          content
        ),
      )}
    </div>
  );
}
