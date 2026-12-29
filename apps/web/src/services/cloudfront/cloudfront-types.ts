export interface Distribution {
  id: string;
  arn: string;
  /** The emulator answers at "127.0.0.1:<port>", not at a cloudfront.net name. */
  domainName: string;
  description: string | null;
  /** "InProgress" or "Deployed". */
  status: string;
  isEnabled: boolean;
}
