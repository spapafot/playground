import Alert from '@cloudscape-design/components/alert';

import { MarkdownText } from '../widgets/MarkdownText';
import type { CustomWidgetResult } from './custom-widget';
import { CustomWidgetFrame, type WidgetActionHandler } from './CustomWidgetFrame';

interface CustomWidgetResultViewProps {
  result: CustomWidgetResult;
  title: string;
  /** Pixels for HTML. */
  height: number;
  onAction: WidgetActionHandler;
}

/** What a custom widget's function answered: HTML, Markdown, JSON or its error. */
export function CustomWidgetResultView({
  result,
  title,
  height,
  onAction,
}: CustomWidgetResultViewProps) {
  switch (result.kind) {
    case 'error':
      return (
        <Alert type="error" header="The function returned an error.">
          {result.errorType ? `${result.errorType}: ${result.message}` : result.message}
        </Alert>
      );
    case 'markdown':
      return <MarkdownText markdown={result.content} />;
    case 'json':
      return <pre className="lc-cw-custom-widget-json">{result.content}</pre>;
    case 'html':
      return (
        <CustomWidgetFrame
          html={result.content}
          title={title}
          height={height}
          onAction={onAction}
        />
      );
  }
}
