/** The permissions boundary a create wizard sends with the new role or user. */
export interface BoundaryChoice {
  usesBoundary: boolean;
  boundaryArn: string | null;
}

/** The message when "Use a permissions boundary" is on and no policy is chosen yet. */
export function validateBoundaryChoice(choice: BoundaryChoice): string | undefined {
  return choice.usesBoundary && !choice.boundaryArn
    ? 'Choose a policy to use as the permissions boundary.'
    : undefined;
}

/** The ARN to send, or undefined when the wizard sets no boundary. */
export function chosenBoundaryArn(choice: BoundaryChoice): string | undefined {
  return (choice.usesBoundary && choice.boundaryArn) || undefined;
}
