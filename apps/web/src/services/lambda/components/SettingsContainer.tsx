import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';

interface SettingsContainerProps {
  title: string;
  description?: string;
  items: KeyValuePairsProps.Item[];
  /** Where the Edit button goes; leave out for read-only settings. */
  editHref?: string;
  /** Tells several Edit buttons on one page apart. */
  editAriaLabel?: string;
  columns?: number;
}

/** A Configuration section the console shows as labelled values with an Edit button. */
export function SettingsContainer({
  title,
  description,
  items,
  editHref,
  editAriaLabel,
  columns = 3,
}: SettingsContainerProps) {
  const navigate = useNavigate();
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={description}
          info={<InfoLink topic={title} />}
          actions={
            editHref && (
              <Button ariaLabel={editAriaLabel} onClick={() => navigate(editHref)}>
                Edit
              </Button>
            )
          }
        >
          {title}
        </Header>
      }
    >
      <KeyValuePairs columns={columns} items={items} />
    </Container>
  );
}
