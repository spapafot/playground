import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import type { ReactNode } from 'react';

import type { Section } from '../s3-types';
import { SettingsSection } from './SettingsSection';

interface SettingContainerProps<Value> {
  title: string;
  description: ReactNode;
  actions?: ReactNode;
  section: Section<Value>;
  children: (value: Value) => ReactNode;
}

/** One setting on a bucket's tab: its header, then the value or why there is none. */
export function SettingContainer<Value>({
  title,
  description,
  actions,
  section,
  children,
}: SettingContainerProps<Value>) {
  return (
    <Container
      header={
        <Header variant="h2" description={description} actions={actions}>
          {title}
        </Header>
      }
    >
      <SettingsSection section={section}>{children}</SettingsSection>
    </Container>
  );
}
