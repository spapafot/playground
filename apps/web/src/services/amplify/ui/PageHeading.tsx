import { Heading, Text } from '@aws-amplify/ui-react';
import type { ReactNode } from 'react';

/** The console sizes its headings by level: h1 "xl" (20px), h2 "large" (16px), both bold. */
export const HEADING_FONT_SIZE = { 1: 'xl', 2: 'large', 3: 'medium' } as const;

export interface PageHeadingProps {
  title: ReactNode;
  /** Secondary text under the heading, across the whole width. May hold a "Learn more" link. */
  description?: ReactNode;
  /** Buttons on the right of the heading. */
  actions?: ReactNode;
  /** Inline content right after the heading, for example a "See examples" link. */
  info?: ReactNode;
  level?: 1 | 2;
}

/** A page or section heading with its actions on the right, as on the captured pages. */
export function PageHeading({ title, description, actions, info, level = 1 }: PageHeadingProps) {
  return (
    <div className="playground-amplify-page-heading">
      <div className="playground-amplify-page-heading__row">
        <div className="playground-amplify-page-heading__title">
          <Heading level={level} fontSize={HEADING_FONT_SIZE[level]}>
            {title}
          </Heading>
          {info}
        </div>
        {actions && <div className="playground-amplify-page-heading__actions">{actions}</div>}
      </div>
      {description && (
        <Text as="div" variation="secondary">
          {description}
        </Text>
      )}
    </div>
  );
}
