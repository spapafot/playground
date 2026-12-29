import Box from '@cloudscape-design/components/box';

import './resource-diff.css';
import { indentJson } from '../../../utils/json';
import { type DiffLine, diffLines } from './line-diff';

interface ResourceDiffProps {
  /** JSON texts. Null where the resource does not exist. */
  before: string | null;
  after: string | null;
}

interface DiffCellsProps {
  line: DiffLine | null;
  changedClassName: string;
  /** Said by screen readers, which don't see the colour. */
  changedLabel: string;
}

function DiffCells({ line, changedClassName, changedLabel }: DiffCellsProps) {
  const className = line?.isChanged ? changedClassName : undefined;
  return (
    <>
      <td className={`cloudformation-diff-number ${className ?? ''}`}>{line?.number}</td>
      <td className={className} aria-label={className && `${changedLabel}: ${line?.text.trim()}`}>
        {line && <span className="cloudformation-diff-text">{line.text}</span>}
      </td>
    </>
  );
}

/** What a change set does to a resource, line by line. */
export function ResourceDiff({ before, after }: ResourceDiffProps) {
  const rows = diffLines(before ? indentJson(before) : '', after ? indentJson(after) : '');
  return (
    <table className="cloudformation-diff" aria-label="Resource before and after the change">
      <colgroup>
        <col className="cloudformation-diff-number" />
        <col />
        <col className="cloudformation-diff-number" />
        <col />
      </colgroup>
      <thead>
        <tr>
          <th colSpan={2} scope="colgroup">
            <Box color="text-body-secondary">Previous template</Box>
            <Box>This is the state of the stack based on the previous deployment.</Box>
          </th>
          <th colSpan={2} scope="colgroup">
            <Box color="text-body-secondary">Proposed resource state</Box>
            <Box>The state of the resource defined in your new template.</Box>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ before: beforeLine, after: afterLine }, index) => (
          <tr key={index}>
            <DiffCells
              line={beforeLine}
              changedClassName="cloudformation-diff-removed"
              changedLabel="Removed"
            />
            <DiffCells
              line={afterLine}
              changedClassName="cloudformation-diff-added"
              changedLabel="Added"
            />
          </tr>
        ))}
      </tbody>
    </table>
  );
}
