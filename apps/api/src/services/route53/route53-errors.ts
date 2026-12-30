interface EntryError {
  RecordName?: string;
  RecordType?: string;
  Message?: string;
}

/** Route 53 puts the text of some errors into fields that the SDK leaves out of the message. */
interface ErrorDetails {
  Message?: string;
  Errors?: EntryError[];
}

function reasonOf({ Message, Errors }: ErrorDetails): string | undefined {
  const reasons = (Errors ?? []).flatMap((entry) => entry.Message ?? []);
  return reasons.length > 0 ? reasons.join(' ') : Message;
}

/** Runs a call and gives its error the reason that Route 53 named. */
export async function withReason<Result>(call: Promise<Result>): Promise<Result> {
  try {
    return await call;
  } catch (error) {
    const reason = error instanceof Error ? reasonOf(error as ErrorDetails) : undefined;
    if (reason && error instanceof Error) error.message = reason;
    throw error;
  }
}

/** A refusal of Playground itself, for a rule that the emulator doesn't check. */
export function refusal(message: string): Error {
  return Object.assign(new Error(message), {
    name: 'InvalidInput',
    $metadata: { httpStatusCode: 400 },
  });
}
