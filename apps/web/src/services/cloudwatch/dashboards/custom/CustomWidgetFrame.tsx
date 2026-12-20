import { useEffect, useMemo, useRef } from 'react';

import {
  attachWidgetActions,
  prepareWidgetHtml,
  type WidgetAction,
  type WidgetFormValues,
} from './widget-html';

export type WidgetActionHandler = (action: WidgetAction, forms: WidgetFormValues) => void;

interface CustomWidgetFrameProps {
  html: string;
  title: string;
  height: number;
  onAction: WidgetActionHandler;
}

/**
 * A custom widget's HTML in a frame that runs none of its scripts; its cwdb-action triggers get
 * the console's listeners when the frame has loaded (widget-html.ts explains why this is safe).
 */
export function CustomWidgetFrame({ html, title, height, onAction }: CustomWidgetFrameProps) {
  const prepared = useMemo(() => prepareWidgetHtml(html), [html]);
  // The listeners are added once per load, so they call whatever handler is current
  const onActionRef = useRef(onAction);
  useEffect(() => {
    onActionRef.current = onAction;
  }, [onAction]);

  return (
    <iframe
      className="lc-cw-custom-widget-frame"
      title={title}
      // No allow-scripts: nothing in the HTML runs. allow-same-origin lets the console page add
      // its listeners; without scripts the frame can't use that origin to reach the page.
      sandbox="allow-same-origin"
      srcDoc={prepared.document}
      style={{ height }}
      onLoad={(event) => {
        const doc = event.currentTarget.contentDocument;
        if (doc === null) return;
        attachWidgetActions(doc, prepared.actions, (action, forms) =>
          onActionRef.current(action, forms),
        );
      }}
    />
  );
}
