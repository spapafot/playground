# Amazon VPC endpoint services

Services that other VPCs reach through an endpoint, on Network or Gateway Load Balancers. The side nav item is "Endpoint services" in the section "PrivateLink and Lattice", below "Endpoints". It is built without a capture, from console conventions and the AWS PrivateLink guide, which names the fields and actions. Lists, forms, details pages and delete dialogs work as described in `vpc-gateways.md` "What the pages share".

Left out: the tab "Allow principals" (it opens a service to other accounts, and Playground has one), the tab "Notifications" (the emulator answers 501), "Monitoring" (the emulator publishes no metrics for a service), and "Service Regions" with "Modify supported Regions" (Playground has one Region).

## Endpoint services

- **List:** H1 "Endpoint services", columns Name, Service ID, Service name, Type ("Interface" or "Gateway Load Balancer"), State, Acceptance required, Private DNS name.
- **Actions:** "Associate or disassociate load balancers", "Modify endpoint acceptance setting", "Modify private DNS name", "Verify domain ownership for private DNS name", "Modify supported IP address types", "Manage tags", "Delete endpoint service".
  - Both DNS actions are disabled for a service on Gateway Load Balancers: "Only a service on Network Load Balancers has a private DNS name."
  - Verify is also disabled without a name ("The service has no private DNS name.") and once the name is verified ("The domain is verified already.").
- **Create endpoint service:**
  - "Endpoint service settings": "Name - optional" and "Load balancer type" with "Network" (default) and "Gateway".
  - "Available load balancers": a table with one checkbox per load balancer of the type: Name, State, VPC ID, Availability Zones, IP address type, Endpoint service. A load balancer that another service uses is disabled, and the last column links that service. Below it "Included Availability Zones" lists the zones of the selected ones. At least one is needed: "Select at least one load balancer."
  - "Additional settings": "Require acceptance for endpoint" with the checkbox "Acceptance required" (selected at first), "Enable private DNS name" with the checkbox "Associate a private DNS name with the service" and the field "Private DNS name" (Network only), "Supported IP address types" with "IPv4" (selected at first) and "IPv6".
  - Messages: "Enter a domain name such as service.example.com.", "Select at least one IP address type.", "IPv6 needs load balancers with the IP address type dualstack."
- **Associate or disassociate load balancers** (`/load-balancers`): the same table with the load balancers of the service selected, and "Save changes". A load balancer that was deleted is not in the table, and saving removes it from the service.
- **The other settings** are dialogs with the fields of the create form and "Save changes". "Verify domain ownership for private DNS name" shows the TXT record (Name, Type, Value) to publish, and "Verify" starts the check.
- **Details:** Service ID, State, Type, Service name, Availability Zones, Acceptance required, Supported IP address types, Private DNS name, Domain verification status, Domain verification type, Domain verification name, Domain verification value. Tabs:
  - "Load balancers": Name, State, VPC ID, Availability Zones, IP address type, with "Associate or disassociate load balancers". A load balancer that was deleted stays in the table with the state "Deleted".
  - "Endpoint connections": Endpoint ID, Owner ID, State, IP address type, Creation time. It refreshes itself while an endpoint is pending or deleting. Actions for the selected one: "Accept endpoint connection request" and "Reject endpoint connection request", both only while it is pending acceptance. The dialogs have the buttons "Accept" and "Reject".
  - "Tags".
- **Delete:** the dialog says that the endpoints of the service must be gone first. A service with a pending or accepted connection is refused.

## Links from other pages

- The dashboard has the card "Endpoint Services".
- "Service name" of an endpoint details page links the endpoint service for a name with a `vpce-svc-` ID.
- Create endpoint takes the service name with `?serviceName=`, and the details page of a service has the button "Create endpoint" in "Endpoint connections". The name still has to be verified there.
- "Services" of Create endpoint lists the services of AWS only.

## Emulator behaviour

- A service lists all Availability Zones of the Region, not the ones of its load balancers.
- `CreateVpcEndpointServiceConfiguration` accepts load balancers that do not exist or that another service uses, and IPv6 without a dualstack load balancer. Playground checks all three first.
- A load balancer can be deleted while a service uses it, and the service keeps its ARN.
- Two endpoints of one VPC cannot both use the private DNS name of a service (`InvalidParameter`).
- An accepted connection cannot be rejected later (`IncorrectState`). On AWS it can.
- A private DNS name starts as `pendingVerification`. `StartVpcEndpointServicePrivateDnsVerification` makes it `verified` after about a second without looking for the TXT record. An endpoint can use the name before that.
- A connection leaves the service when its endpoint is deleted. A rejected one does not stop the delete of the service.
- Connection notifications and the payer responsibility answer 501. DescribeVpcEndpointServicePermissions and ModifyVpcEndpointServicePermissions work since release 1.0.1407; the own account can connect without a permission, so Playground leaves them out.
