import { Button, Divider, Flex, Heading, Text } from '@aws-amplify/ui-react';
import type { ReactNode } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { HEADING_FONT_SIZE } from '../ui';

export const GIT_STEPS = [
  { label: 'Choose source code provider' },
  { label: 'Add repository and branch' },
  { label: 'App settings' },
  { label: 'Review' },
] as const;

export const MANUAL_STEPS = [
  { label: 'Choose create method' },
  { label: 'Start a manual deployment' },
] as const;

export interface CreateHeadingProps {
  title: string;
  description?: ReactNode;
  /** Step 1 keeps its text 4px under the heading; the manual deployment page 16px (captured). */
  isCompact?: boolean;
}

/** The h1 of a Create app step; the text under it is in the primary colour, as captured. */
export function CreateHeading({ title, description, isCompact = false }: CreateHeadingProps) {
  return (
    <Flex direction="column" gap={isCompact ? 'xxs' : 'medium'}>
      <Heading level={1} fontSize={HEADING_FONT_SIZE[1]}>
        {title}
      </Heading>
      {description && <Text as="div">{description}</Text>}
    </Flex>
  );
}

export interface CreateFooterProps {
  onCancel: () => void;
  /** Step 1 shows "Cancel" as a link button; the later steps show a normal button. */
  cancelAsLink?: boolean;
  onPrevious?: () => void;
  primaryLabel: string;
  onPrimary: () => void;
  primaryDisabled?: boolean;
  isSubmitting?: boolean;
}

/** The divider and right-aligned buttons under every Create app step. */
export function CreateFooter({
  onCancel,
  cancelAsLink = false,
  onPrevious,
  primaryLabel,
  onPrimary,
  primaryDisabled = false,
  isSubmitting = false,
}: CreateFooterProps) {
  return (
    <Flex direction="column" gap="medium">
      <Divider size="small" />
      <Flex justifyContent="flex-end" gap="small">
        <Button variation={cancelAsLink ? 'link' : undefined} onClick={onCancel}>
          Cancel
        </Button>
        <Button isDisabled={!onPrevious || isSubmitting} onClick={onPrevious}>
          Previous
        </Button>
        <DoubleClickGuard>
          <Button
            variation="primary"
            isDisabled={primaryDisabled}
            isLoading={isSubmitting}
            loadingText={primaryLabel}
            onClick={onPrimary}
          >
            {primaryLabel}
          </Button>
        </DoubleClickGuard>
      </Flex>
    </Flex>
  );
}
