import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';

interface SettingsContainerProps {
  title: string;
  description: string;
  /** Leave out for the containers that have no Info link in the console. */
  hasInfo?: boolean;
  /** The Edit button's page and its aria-label ("Edit email"); read-only without them. */
  edit?: { href: string; ariaLabel: string };
  children: ReactNode;
}

/** One settings container of the Authentication methods, Sign-in and Sign-up pages. */
export function SettingsContainer({
  title,
  description,
  hasInfo = true,
  edit,
  children,
}: SettingsContainerProps) {
  const navigate = useNavigate();
  return (
    <div data-testid="settings-container">
      <Container
        header={
          <Header
            variant="h2"
            info={hasInfo ? <InfoLink topic={title} /> : undefined}
            description={description}
            actions={
              edit ? (
                <Button ariaLabel={edit.ariaLabel} onClick={() => navigate(edit.href)}>
                  Edit
                </Button>
              ) : undefined
            }
          >
            {title}
          </Header>
        }
      >
        {children}
      </Container>
    </div>
  );
}
