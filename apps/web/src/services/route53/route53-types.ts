export interface HostedZone {
  /** Without the "/hostedzone/" that Route 53 puts in front. */
  id: string;
  /** Without the dot at its end. */
  name: string;
  isPrivate: boolean;
  recordCount: number;
  description: string | null;
}
