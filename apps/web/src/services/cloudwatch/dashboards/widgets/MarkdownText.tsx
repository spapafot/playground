import Box from '@cloudscape-design/components/box';
import Link from '@cloudscape-design/components/link';
import type { ReactNode } from 'react';

const HEADING_PATTERN = /^(#{1,6})\s+(.*)$/;
const BULLET_PATTERN = /^\s*[-*+]\s+(.*)$/;
const NUMBERED_PATTERN = /^\s*\d+[.)]\s+(.*)$/;
/** Links, **bold**, `code`; "[button:Text](url)" is CloudWatch's button link. */
const INLINE_PATTERN = /\[(?:button:)?([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|`([^`]+)`/g;
const SAFE_URL_PATTERN = /^(https?:\/\/|\/|#)/i;
/** A line that opens or closes a fenced code block, with or without a language. */
const FENCE_PATTERN = /^\s*```/;

/** Text with links, bold and code spans as React nodes; never raw HTML. */
function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    const index = match.index;
    if (index > lastIndex) nodes.push(text.slice(lastIndex, index));
    const [whole, linkText, url, bold, code] = match;
    const key = `${index}-${whole}`;
    if (linkText !== undefined && url !== undefined) {
      nodes.push(
        SAFE_URL_PATTERN.test(url) ? (
          <Link key={key} href={url} external={/^https?:/i.test(url)}>
            {linkText}
          </Link>
        ) : (
          linkText
        ),
      );
    } else if (bold !== undefined) {
      nodes.push(<b key={key}>{bold}</b>);
    } else if (code !== undefined) {
      nodes.push(
        <Box key={key} variant="code">
          {code}
        </Box>,
      );
    }
    lastIndex = index + whole.length;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

interface Block {
  kind: 'heading' | 'bullets' | 'numbers' | 'paragraph' | 'code';
  level: number;
  lines: string[];
}

function toBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  let code: Block | null = null;
  for (const line of markdown.split(/\r?\n/)) {
    if (code !== null) {
      if (FENCE_PATTERN.test(line)) code = null;
      else code.lines.push(line);
      continue;
    }
    if (FENCE_PATTERN.test(line)) {
      code = { kind: 'code', level: 0, lines: [] };
      blocks.push(code);
      continue;
    }
    if (line.trim() === '') {
      blocks.push({ kind: 'paragraph', level: 0, lines: [] });
      continue;
    }
    const heading = HEADING_PATTERN.exec(line.trim());
    const bullet = BULLET_PATTERN.exec(line);
    const numbered = NUMBERED_PATTERN.exec(line);
    const last = blocks.at(-1);
    if (heading) {
      blocks.push({ kind: 'heading', level: heading[1]?.length ?? 1, lines: [heading[2] ?? ''] });
    } else if (bullet || numbered) {
      const kind = bullet ? 'bullets' : 'numbers';
      const item = (bullet ?? numbered)?.[1] ?? '';
      if (last?.kind === kind) last.lines.push(item);
      else blocks.push({ kind, level: 0, lines: [item] });
    } else if (last?.kind === 'paragraph') {
      last.lines.push(line.trim());
    } else {
      blocks.push({ kind: 'paragraph', level: 0, lines: [line.trim()] });
    }
  }
  return blocks.filter((block) => block.lines.length > 0);
}

/**
 * A text widget's Markdown: headings, paragraphs, lists, code blocks, links, bold and code
 * spans.
 */
export function MarkdownText({ markdown }: { markdown: string }) {
  return (
    <div className="lc-cw-markdown">
      {toBlocks(markdown).map((block, index) => {
        const key = `${index}-${block.kind}`;
        if (block.kind === 'heading') {
          return (
            <Box key={key} variant={block.level === 1 ? 'h2' : 'h3'}>
              {renderInline(block.lines[0] ?? '')}
            </Box>
          );
        }
        if (block.kind === 'code') {
          return (
            <Box key={key} variant="pre">
              {block.lines.join('\n')}
            </Box>
          );
        }
        if (block.kind === 'bullets' || block.kind === 'numbers') {
          const items = block.lines.map((item, itemIndex) => (
            <li key={`${itemIndex}-${item}`}>{renderInline(item)}</li>
          ));
          return block.kind === 'bullets' ? <ul key={key}>{items}</ul> : <ol key={key}>{items}</ol>;
        }
        return (
          <Box key={key} variant="p">
            {renderInline(block.lines.join(' '))}
          </Box>
        );
      })}
    </div>
  );
}
