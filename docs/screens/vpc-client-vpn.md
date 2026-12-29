# Amazon VPC Client VPN

Client VPN endpoints let single computers connect to a VPC with OpenVPN. The side nav item "Client VPN endpoints" is the last one of the section "Virtual private network (VPN)". It is built without a capture, from console conventions and the Client VPN administrator guide, which names the fields, tabs and actions. Lists, forms, details pages and delete dialogs work as described in `vpc-gateways.md` "What the pages share".

## List

- H1 "Client VPN endpoints", columns Name, Client VPN endpoint ID, State, VPC ID, Client IPv4 CIDR, Transport protocol, VPN port, Description. "Filter by VPC" applies to the VPC of the endpoint.
- **Actions:** "Modify Client VPN endpoint", "Download client configuration", "Manage tags", "Delete Client VPN endpoint".
  - The download saves `downloaded-client-config.ovpn`.
  - Delete is disabled while the endpoint has a target network: "Disassociate the target networks first."

## Create Client VPN endpoint

"Choose setup method" comes first, with "Quickstart" ("Create an endpoint with recommended defaults.") and "Standard" ("Configure all settings of the endpoint."). Standard is chosen at the start.

**Quickstart** has "Name - optional", "Client IPv4 CIDR", "VPC", "Subnets" and "Server certificate ARN". The server certificate is the client certificate too. The endpoint gets the default settings below, a target network association per subnet, and an authorization rule that lets all users reach the IPv4 CIDR blocks of the VPC.

**Standard:**

- **Client VPN endpoint settings:** "Name - optional", "Description - optional", "Endpoint IP address type" and "Traffic IP address type" ("IPv4", "Dual-stack"), "Client IPv4 CIDR" (placeholder `10.100.0.0/22`).
- **Authentication:** "Server certificate ARN" (with refresh, "Request certificate" and "Import certificate", as in the other certificate fields), the checkbox "Use mutual authentication" (checked at the start) with "Client certificate ARN", and the checkbox "Use user-based authentication" with "SAML provider ARN".
- **Connection logging:** "Enable log details on client connections" with "CloudWatch Logs log group name" (a select of the log groups) and "CloudWatch Logs log stream name - optional".
- **Client connect handler:** "Enable client connect handler" with "Client connect handler ARN" (a select of the functions whose name begins with `AWSClientVPN-`).
- **Other parameters:** "DNS server 1 IP address - optional", "DNS server 2 IP address - optional", "Transport protocol" ("UDP", "TCP"), "Enable split-tunnel", "VPC ID - optional", "Security group IDs - optional", "VPN port" (443, 1194), "Session timeout hours" (8, 10, 12, 24), "Disconnect on session timeout", "Enable client login banner" with "Client login banner text", "Client Route Enforcement".
- **Defaults:** IPv4 and IPv4, UDP, port 443, 24 hours, disconnect on, everything else off.

Certificates come from AWS Certificate Manager, shown as domain name with the ARN below. Only issued certificates can be chosen ("The certificate is not issued.").

**Messages:**

- "Enter an IPv4 CIDR block such as 10.100.0.0/22." / "The size of the client CIDR block must be from /22 to /12." / "The CIDR block has host bits. Use `<cidr>`."
- "Select a server certificate." / "Select a client certificate." / "Select a SAML provider." / "Choose at least one authentication method."
- "Select a log group." / "Enter up to 512 characters without : and \*."
- "Select a function."
- "Enter an IP address such as 10.0.0.2." With the traffic type "Dual-stack", IPv6 addresses work too: "Enter an IP address such as 10.0.0.2 or 2001:db8::2."
- "Enter the text of the banner, up to 1400 characters."
- Quickstart: "Select a VPC.", "Choose at least one subnet."

## Modify Client VPN endpoint (`/modify`)

The fields of Standard, without the IP address types, the client CIDR, the authentication methods and the transport protocol, which are fixed. The button is "Modify Client VPN endpoint". While the endpoint has a target network, "VPC ID" is text. An endpoint with a VPC needs a security group ("Choose at least one security group."). A change of the DNS servers is refused when they changed after the page opened (see "Edits" in `vpc.md`). It keeps what the page does not show: the self-service portal, the authorization context of the connection log, and the authorization policy, device posture and transit gateway settings.

## Details

- **Details:** Client VPN endpoint ID, State, Description, DNS name, Client IPv4 CIDR, Endpoint IP address type, Traffic IP address type, VPC ID, Server certificate ARN, Authentication ("Mutual authentication", "Federated authentication"), Client certificate ARN, SAML provider ARN, Connection logging, CloudWatch Logs log group (a link), CloudWatch Logs log stream, Client connect handler ARN (a link to the function), DNS servers, Transport protocol, VPN port, Split-tunnel, Session timeout hours, Disconnect on session timeout, Client login banner, Client Route Enforcement, Creation time. Certificate ARNs link to their pages in ACM.
- **Tab "Target network associations":** Association ID, Subnet ID, VPC ID, State, Security groups. "Associate target network" opens a dialog with "VPC" (text once the endpoint has one) and "Choose a subnet to associate". Action "Disassociate target network".
- **Tab "Security groups":** the applied groups as links, with "Apply security groups", which opens a dialog with "Security group IDs". A chosen group that was deleted meanwhile stays as a token with its ID, and the field warns "<group> no longer exists. Remove it." It is disabled until the endpoint has a VPC ("Associate a target network first.").
- **Tab "Authorization rules":** Destination CIDR, Access group ID ("All users" without one), State, Description. "Add authorization rule" opens a dialog with "Destination network to enable access", "Grant access to" ("Allow access to all users", "Allow access to users in a specific access group"), "Access group ID" and "Description - optional". Action "Remove authorization rule".
- **Tab "Route table":** Destination CIDR, Target subnet, Type, Origin, State, Description. "Create route" opens a dialog with "Route destination", "Subnet ID for target network association" (the associated subnets and "local") and "Description - optional". Action "Delete route", disabled for the route of an association ("Disassociate the target network to delete this route.").
- **Tab "Tags".**

## Rules Playground adds

- The client CIDR block must not overlap with the VPC, as the guide says. The API checks it when a VPC is chosen and when a subnet is associated.
- Quickstart takes one subnet per Availability Zone. If a step fails, the API removes the endpoint again.
- The VPC of an endpoint with a target network cannot be changed.
- A subnet or VPC with a target network association cannot be deleted: "Disassociate the Client VPN target networks in this subnet first: `<subnet id>` (`<endpoint id>`)." The Delete VPC dialog shows the reason before the delete too.

## Emulator behaviour

- No client can connect, so there is no "Connections" tab, no connection log gets an event, and the client connect handler is never invoked. The exported configuration has no server certificate.
- An endpoint needs a client IPv4 CIDR block, so the type IPv6 is not offered.
- Enabling the self-service portal creates no portal and no URL, and an endpoint for a transit gateway gets no attachment. Neither is offered.
- Left out: "Active Directory authentication" (Playground has no Directory Service to choose a directory from), "Enable device posture" and authorization policies. The emulator stores the last two without a check and accepts no client connections, so they would have no effect.
- Left out: importing and exporting a certificate revocation list. The emulator keeps the list, but no client can connect.
- The emulator accepts a certificate that is not issued, and the ARN of a SAML provider or function that does not exist.
- A new endpoint is "Pending associate". The first target network makes it "Available", sets its VPC, applies the default security group and adds a route to the VPC.
- Two subnets of one Availability Zone, and a subnet of another VPC, are refused.
- After a disassociation the routes that were added by hand stay. On AWS they go with the target network. They can be deleted.
- The emulator deletes the subnet and the security group of an association.
- A deleted endpoint is listed as "Deleting" for about a second.
