# Amazon VPC endpoints

The "PrivateLink and Lattice" pages of the VPC console. They are built without a capture, from console conventions and the AWS documentation. The list, create, details and delete conventions are in `vpc-gateways.md` "What the pages share".

## Endpoints

### List

- H1 "Endpoints", columns: Name, VPC endpoint ID, Endpoint type, Status, Service name, VPC ID, Subnets, Creation time.
- VPC endpoints and EC2 Instance Connect Endpoints share the list. Types read "Gateway", "Interface", "Gateway Load Balancer" and "EC2 Instance Connect Endpoint".
- Actions: "Manage subnets" (interface), "Manage route tables" (gateway), "Manage security groups" (interface, Instance Connect), "Manage policy" (endpoints with a policy), "Modify private DNS name" (interface), "Modify client IP preservation" (Instance Connect), "Manage tags", "Delete VPC endpoint". An action the type does not have is disabled and says which type has it.
- The delete dialog says that a gateway endpoint's routes are removed, and for the other types that connections stop working.
- The list refreshes itself while an endpoint is being created, changed or deleted.

### Create endpoint

- "Endpoint settings": "Name - optional" and "Type": "AWS services" (default), "EC2 Instance Connect Endpoint", "Endpoint services that use NLBs and GWLBs".
- "Services" (AWS services): a table with a search and one selection: Service name, Owner, Type. S3 is there twice, as a gateway and as an interface service. Endpoint services of the account are not in it.
- "Service settings" (endpoint services): "Service name" with the button "Verify service". A found service shows "Service name verified. Type: `<type>`"; an unknown one "No endpoint service has this name." With `?serviceName=` the form opens on this type with the name filled in.
- "Network settings": "VPC". Changing it clears the subnets, security groups and route tables. For an interface endpoint of a service with a private name "Enable DNS name" (on by default); for Instance Connect "Preserve Client IP" (off).
- The rest follows the type of the chosen service:
  - Gateway: "Route tables", a table with checkboxes. None is allowed.
  - Interface: "Subnets", one row per Availability Zone with a checkbox, the subnet and "IPv4 address - optional". Zones the service is not in are disabled. Then "IP address type", "Security groups - optional".
  - Gateway Load Balancer: "Subnet", "IP address type".
  - Instance Connect: "Subnet", "IP address type", "Security groups - optional".
- "IP address type": "IPv4", "IPv6", "Dualstack". The last two are disabled for services without IPv6 and need an IPv6 block in each chosen subnet.
- "Policy" (gateway and interface, when the service takes one): "Full access" or "Custom" with a JSON editor. For an interface endpoint, "Policy" says here, on Manage policy and on the Policy tab that the emulator stores the policy of an interface endpoint without applying it.
- Messages: "Choose a service.", "Enter a service name and verify it.", "Choose a VPC.", "Choose at least one subnet.", "Choose a subnet.", "The subnet `<id>` has no IPv6 CIDR block.", "Turn on DNS resolution and DNS hostnames in the VPC first.", "Enter a policy."

### Details

- Details: Endpoint ID, Status, Status message, Creation time, Endpoint type, VPC ID, Service name (a link to the endpoint service when it is one of the account); for every type but gateway also IP address type and DNS names; "Private DNS names enabled" for interface endpoints and "Preserve Client IP" for Instance Connect.
- Tabs by type:
  - Gateway: "Route tables", "Policy", "Tags".
  - Interface: "Subnets", "Security groups", "Policy", "Tags".
  - Gateway Load Balancer: "Subnets", "Tags".
  - Instance Connect: "Subnets", "Security groups", "Tags".
- "Subnets" lists Name, Subnet ID, Availability Zone, IPv4 addresses, IPv6 addresses and Network interface ID.
- Each tab has the button of its "Manage" page when the type can change the setting.

### Manage pages

- "Manage route tables", "Manage subnets", "Manage security groups" and "Manage policy" show the create form's control with the current values, "Cancel" and "Save changes". They return to the setting's tab.
- An interface endpoint keeps at least one subnet and one security group: "Choose at least one subnet.", "Choose at least one security group."
- "Manage policy" refuses the save when the policy changed after the page opened (see "Edits" in `vpc.md`).
- Opened for a type that does not have the setting, a page says so instead of showing the form.
- "Modify private DNS name" and "Modify client IP preservation" are dialogs with one checkbox. Private DNS cannot be turned on while the VPC has DNS resolution or DNS hostnames off.

### Emulator behaviour

- An interface endpoint is `pending` for about a second. Its network interfaces exist and are listed at once. Its DNS name reads `127.0.0.1`, because the emulator answers there.
- An endpoint without security groups gets the VPC's default group.
- Two subnets of one zone answer `DuplicateSubnetsInSameZone`. A second endpoint with private DNS for the same service and VPC answers `InvalidParameter`.
- A second gateway endpoint for the same service and route table answers `RouteAlreadyExists`.
- `ModifyVpcEndpoint` answers 501 for a change to IPv6 or dualstack and ignores a change to IPv4, so the address type has no action. It accepts removing the last subnet, which Playground does not offer.
- The DNS record type, private DNS only for the inbound Resolver endpoint, and resource and service network endpoints answer 501.
- A deleted VPC endpoint is gone at once; a deleted Instance Connect endpoint stays listed as `delete-complete` until the emulator restarts.
- A change of the subnets makes a rejected endpoint available again, so "Manage subnets" is disabled for one: "The endpoint service rejected this endpoint."
- A private DNS name stays unverified until someone starts a check. The pages load the state again for 15 seconds after that.
- Instance Connect endpoints have no network interface in the lists, so their "Subnets" tab shows no addresses. While one exists, its subnet cannot be deleted.
