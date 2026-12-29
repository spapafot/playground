import Icon from '@cloudscape-design/components/icon';
import type { ReactNode } from 'react';

import './chat-card.css';

interface ChatCardProps {
  kind: 'question' | 'answer';
  /** Something else on the page shows this answer. */
  isSelected?: boolean;
  children: ReactNode;
}

/** A question or an answer beside the picture of the user or of the model. */
export function ChatCard({ kind, isSelected = false, children }: ChatCardProps) {
  const isAnswer = kind === 'answer';
  const classNames = [
    'chat-card',
    isAnswer && 'chat-card--answer',
    isSelected && 'chat-card--selected',
  ];
  return (
    <div
      className={classNames.filter(Boolean).join(' ')}
      role="group"
      aria-label={isAnswer ? 'Answer' : 'Question'}
    >
      <span className="chat-card__avatar">
        <Icon name={isAnswer ? 'gen-ai' : 'user-profile'} />
      </span>
      <div>{children}</div>
    </div>
  );
}
