interface CallerIdentity {
  /** What kind of identity it is, in the words of the console. */
  label: string;
  name: string;
}

const ARN_RESOURCE_INDEX = 5;

/** The part of a resource after its last slash: users can have a path, "user/teams/dev/anna". */
function lastSegment(resource: string): string {
  return resource.slice(resource.lastIndexOf('/') + 1);
}

/**
 * Reads the kind and the name of an identity from the ARN that STS returns for it. Returns null
 * while the ARN is unknown.
 */
export function describeCaller(callerArn: string | null | undefined): CallerIdentity | null {
  if (!callerArn) {
    return null;
  }
  // A name can contain a colon only after the resource part began
  const resource = callerArn.split(':').slice(ARN_RESOURCE_INDEX).join(':');
  if (resource === 'root') {
    return { label: 'Signed in as', name: 'Root user' };
  }
  if (resource.startsWith('user/')) {
    return { label: 'IAM user', name: lastSegment(resource) };
  }
  if (resource.startsWith('assumed-role/')) {
    // Role name and session name, as the console writes them
    return { label: 'Assumed role', name: resource.slice('assumed-role/'.length) };
  }
  if (resource.startsWith('federated-user/')) {
    return { label: 'Federated user', name: resource.slice('federated-user/'.length) };
  }
  return { label: 'Identity', name: callerArn };
}
