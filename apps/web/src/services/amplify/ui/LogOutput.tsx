import { Accordion, Heading, VisuallyHidden } from '@aws-amplify/ui-react';
import type { ReactNode } from 'react';

import { StatusLabel, type StatusLabelStatus } from './StatusLabel';

export interface LogOutputSection {
  title: string;
  status?: StatusLabelStatus;
  /** Text before the status icon; the console shows the step's duration ("2 seconds"). */
  statusText?: ReactNode;
  lines: readonly string[];
  defaultOpen?: boolean;
}

export interface LogOutputProps {
  sections: readonly LogOutputSection[];
}

function sectionValue(index: number): string {
  return `log-section-${index}`;
}

/**
 * The deployment log of the console: one accordion item per build phase, each holding numbered
 * monospace lines. The numbering starts at 0, as on the saved page.
 */
export function LogOutput({ sections }: LogOutputProps) {
  const defaultValue = sections.flatMap((section, index) =>
    section.defaultOpen ? [sectionValue(index)] : [],
  );
  return (
    <Accordion.Container className="amplify-log-output" allowMultiple defaultValue={defaultValue}>
      {sections.map((section, index) => (
        <Accordion.Item
          key={sectionValue(index)}
          value={sectionValue(index)}
          className="amplify-log-output__accordionItem"
        >
          <Accordion.Trigger className="amplify-log-output__accordionTrigger">
            <span className="playground-amplify-log-output__trigger-row">
              <Heading level={3} fontSize="medium">
                {section.title}
              </Heading>
              {section.status && (
                <StatusLabel status={section.status}>
                  {section.statusText ?? <VisuallyHidden>{section.status}</VisuallyHidden>}
                </StatusLabel>
              )}
            </span>
            <Accordion.Icon />
          </Accordion.Trigger>
          <Accordion.Content>
            <div className="amplify-log-output__logLine">
              {section.lines.map((line, lineIndex) => (
                <div key={lineIndex} className="playground-amplify-log-output__row">
                  <div className="amplify-log-output__logIndexContainer">
                    <p className="amplify-text amplify-log-output__logIndex">{lineIndex}</p>
                  </div>
                  <p className="amplify-text amplify-log-output__logContent">{line}</p>
                </div>
              ))}
            </div>
          </Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Container>
  );
}
