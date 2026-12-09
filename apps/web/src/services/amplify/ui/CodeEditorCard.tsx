import { Card, Loader, Text } from '@aws-amplify/ui-react';
import { lazy, Suspense, type ReactNode } from 'react';

import type { CodeEditorLanguage } from './code-editor-types';
import { Icon } from './Icon';

const CodeMirrorEditor = lazy(() => import('./CodeMirrorEditor'));

export interface CodeEditorCardProps {
  /** Shown in the card header, for example "amplify.yml". */
  fileName: string;
  value: string;
  /** Leave out for a read-only view. */
  onChange?: (value: string) => void;
  language: CodeEditorLanguage;
  readOnly?: boolean;
  /** Leave out to size the editor to its content, as the console's editors are. */
  minHeight?: number;
  ariaLabel: string;
  /** Buttons on the right of the header, for example "Download". */
  headerActions?: ReactNode;
}

/**
 * The console's code editor card: a file name header over CodeMirror with line numbers. JSON
 * gets a parse linter with gutter markers; YAML gets highlighting.
 */
export function CodeEditorCard({
  fileName,
  value,
  onChange,
  language,
  readOnly = onChange === undefined,
  minHeight,
  ariaLabel,
  headerActions,
}: CodeEditorCardProps) {
  return (
    <Card variation="outlined" className="amplify-code-editor">
      <div className="amplify-code-editor__header">
        <Icon name="file" size={16} />
        <Text as="p">{fileName}</Text>
        {headerActions && (
          <div className="playground-amplify-code-editor__actions">{headerActions}</div>
        )}
      </div>
      <div className="playground-amplify-code-editor__body">
        <Suspense
          fallback={
            <div className="playground-amplify-code-editor__loading">
              <Loader />
              <span>Loading editor</span>
            </div>
          }
        >
          <CodeMirrorEditor
            value={value}
            onChange={onChange}
            language={language}
            readOnly={readOnly}
            minHeight={minHeight === undefined ? undefined : `${minHeight}px`}
            ariaLabel={ariaLabel}
          />
        </Suspense>
      </div>
    </Card>
  );
}
