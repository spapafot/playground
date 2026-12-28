import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/concepts.html',
  topics: {
    'Launch an instance': `
      An instance is a virtual server. You choose an image, an instance type, a key pair, the
      network and the storage. Everything else has a default that you can change.
    `,
    'Name and tags': `
      The name is a tag with the key Name. Other tags help to find instances and to sort costs. A
      tag can be added to the volumes and network interfaces of the instance too.
    `,
    'Application and OS Images (Amazon Machine Image)': `
      An Amazon Machine Image (AMI) is the template of the instance: the operating system, installed
      software and the layout of the volumes. Its architecture has to match the instance type.
    `,
    'Amazon Machine Images (AMIs)': `
      An AMI is a template for instances: the operating system, installed software and the layout of
      the volumes. Create one from an instance that is set up the way you need it, and launch copies
      of it. A disabled AMI is listed only under Disabled images, and starts no instance until you
      enable it again.
    `,
    'AMI details': `
      The owner, the architecture, the root device and the snapshots of the image. The AMI ID
      differs from Region to Region, also for the same image.
    `,
    'AMI availability': `
      A deprecated AMI can still be used by ID but no longer shows up in searches of others. A
      disabled AMI cannot be used for new instances and loses its shared access until it is enabled
      and shared again. Deregistration protection keeps it from being deregistered by mistake.
    `,
    'Free tier only': `
      Shows only images that the AWS Free Tier covers.
    `,
    Architecture: `
      The processor that the image was built for: 64-bit x86 for Intel and AMD, 64-bit Arm for AWS
      Graviton. Image and instance type have to match.
    `,
    'Boot mode': `
      How the instance starts: with UEFI or with legacy BIOS. An image can require one of them or
      prefer UEFI. The instance type has to support it.
    `,
    'Root device name': `
      The name of the volume that the instance starts from, for example /dev/xvda. The operating
      system of the image expects this name.
    `,
    Username: `
      The user of the operating system that you sign in with over SSH. It depends on the image:
      ec2-user on Amazon Linux, ubuntu on Ubuntu.
    `,
    'Instance type': `
      Sets the vCPUs, the memory, the network and the price of the instance. The letters name the
      family, for example t for small changing loads, m for general use, c for computing and r for
      memory. "Get advice" lists the types with the vCPUs, memory, storage and network that you need.
    `,
    'Instance types': `
      The families are made for different loads: general purpose, compute optimized, memory
      optimized, storage optimized and accelerated computing. Compare vCPUs, memory, network and
      price here, or let the instance type finder list the types that meet your limits.
    `,
    'Instance type requirements': `
      Instead of names of instance types, describe what you need, such as vCPUs and memory. EC2 then
      uses every type that fits, including new ones. That makes it easier to get Spot capacity.
    `,
    'Key pair (login)': `
      You prove your identity to the instance with a private key. EC2 stores only the public key and
      puts it on the instance. Without a key pair you need another way in, such as Session Manager.
    `,
    'Key pairs': `
      A key pair is a public and a private key. EC2 stores the public one and puts it on new
      instances. Only you have the private one: if you lose it, nobody can restore it.
    `,
    'Create key pair': `
      EC2 creates the keys and gives you the private one once, as a file. Store it safely. Use the
      .pem format with OpenSSH and .ppk with PuTTY.
    `,
    'Import key pair': `
      Upload the public key of a pair that you created yourself. The private key never leaves your
      computer.
    `,
    'Key pair type': `
      ED25519 keys are short and fast. RSA keys also work with old clients and are needed for
      Windows instances.
    `,
    'Private key file format': `
      Use .pem with OpenSSH, on Linux, macOS and Windows. Use .ppk with PuTTY.
    `,
    'Network settings': `
      The VPC and the subnet of the instance, whether it gets a public IP address, and the security
      groups that decide which traffic may reach it.
    `,
    Network: `
      The VPC in which the instances run. They reach other resources of this VPC with private
      addresses.
    `,
    VPC: `
      The virtual network of the resource. Its security groups, subnets and load balancers have to
      be in the same VPC. It cannot be changed later.
    `,
    Subnet: `
      A part of the VPC in one Availability Zone. In a public subnet, which has a route to an
      internet gateway, an instance with a public IP address can be reached from the internet.
    `,
    'Availability Zone': `
      A separate location inside the Region. Spread your resources over several zones, so that a
      failure of one does not stop your application. A volume can be attached only to instances in
      its zone.
    `,
    'Availability Zones and subnets': `
      The group starts its instances in these subnets and spreads them evenly over the zones. Choose
      at least two zones.
    `,
    'Auto-assign public IP': `
      Gives the instance a public IPv4 address from the pool of Amazon. The address changes when the
      instance is stopped and started. Use an Elastic IP address for one that stays.
    `,
    'Firewall (security groups)': `
      A security group is a set of rules that say which traffic may reach the instance. Traffic that
      no rule allows is blocked. Allow SSH only from your own address.
    `,
    'Security groups': `
      A security group is a virtual firewall for instances and other resources. Its rules only allow
      traffic. It remembers connections: the answer to an allowed request always gets through.
    `,
    'Create security group': `
      Choose the VPC and add rules for the traffic to allow. A new group allows no inbound traffic
      and all outbound traffic. The name, the description and the VPC cannot be changed later.
    `,
    'Security group name': `
      Up to 255 characters, unique in the VPC, and not starting with sg-. The name cannot be changed
      later.
    `,
    Description: `
      A short text that says what the resource or the rule is for. The description of a security
      group cannot be changed later. The one of a rule can.
    `,
    'Edit inbound rules': `
      Inbound rules say which traffic may reach the resources of this group. A change has an effect
      at once, also on resources that run already.
    `,
    'Edit outbound rules': `
      Outbound rules say which traffic the resources of this group may start. A change has an effect
      at once, also on resources that run already.
    `,
    'Inbound rules': `
      Each rule allows a protocol, a range of ports and a source. Traffic that no rule allows is
      blocked.
    `,
    'Outbound rules': `
      Each rule allows a protocol, a range of ports and a destination. Traffic that no rule allows
      is blocked.
    `,
    Type: `
      A common protocol such as SSH or HTTPS, which fills in the protocol and the port, or a custom
      rule.
    `,
    Protocol: `
      The network protocol of the rule: TCP, UDP, ICMP or another one by its number. All allows
      every protocol.
    `,
    'Port range': `
      One port or a range such as 8000-8080. For ICMP it is the type and the code.
    `,
    'Source type': `
      Where the traffic comes from: any address, your own address, or a custom source such as a
      range of addresses, a prefix list or another security group.
    `,
    Source: `
      A range of addresses in CIDR form, a prefix list or another security group. With a security
      group, the resources in that group may connect.

      0.0.0.0/0 opens the port to everyone.
    `,
    'Destination type': `
      Where the traffic goes: any address, your own address, or a custom destination such as a range
      of addresses, a prefix list or another security group.
    `,
    Destination: `
      A range of addresses in CIDR form, a prefix list or another security group.
    `,
    'Manage stale rules': `
      A rule is stale when the security group it names was deleted, or is in a peer VPC that is no
      longer connected. It has no effect any more and can be deleted.
    `,
    'Storage (volumes)': `
      The volumes that an instance from this template gets, in addition to or instead of those of
      the image. EBS volumes keep their data when the instance stops.
    `,
    'Configure storage': `
      The root volume holds the operating system. Add more volumes for data, so that it can live
      longer than the instance. EBS volumes keep their data when the instance stops.
    `,
    'Instance volumes': `
      The volumes that the new image contains. EC2 takes a snapshot of each, and an instance from
      the image gets its own copies.
    `,
    Volumes: `
      An EBS volume is a disk on the network. Attach it to an instance in the same Availability
      Zone. Its data stays when the instance stops, and its size, type and speed can be changed
      while it is in use.
    `,
    'Volume details': `
      The size, the type, the speed and the state of the volume, the instance it is attached to and
      the snapshot it came from.
    `,
    'Create volume': `
      Create an empty volume or one with the data of a snapshot. It has to be in the Availability
      Zone of the instance that will use it.
    `,
    'Modify volume': `
      Change the type, the size and the speed while the volume is in use. It can only grow.
      Afterwards, extend the file system in the operating system.

      The number of changes in one day is limited.
    `,
    'Attach volume': `
      Connects the volume to an instance in the same Availability Zone. An empty volume needs a file
      system before you can use it.
    `,
    'Copy volume': `
      Creates a new volume with the same data in the same Availability Zone. It can be used while
      the data is still copied.
    `,
    'Volume type': `
      gp3 fits most uses, with speed that you set apart from the size. io2 is for databases that
      need a fast disk all the time. st1 and sc1 are cheap hard disks for large files that are read
      in order.
    `,
    'Size (GiB)': `
      The size of the volume. The possible range depends on the volume type. A volume can grow later
      but not shrink.
    `,
    IOPS: `
      The number of reads and writes per second that the volume can do. You can set it for gp3, io1
      and io2. For gp2 it follows the size.
    `,
    'Throughput (MiB/s)': `
      The amount of data per second that the volume can move. You can set it only for gp3.
    `,
    'Device name': `
      The name under which the instance sees the volume, for example /dev/sdf. The operating system
      may use another name, such as /dev/nvme1n1.
    `,
    'Snapshot ID': `
      The snapshot whose data the volume starts with. Without one the volume is empty.
    `,
    'Amazon EBS Multi-Attach': `
      Lets up to 16 instances in one zone use an io1 or io2 volume at the same time. The file system
      has to be made for it, or data gets damaged.
    `,
    Encryption: `
      Encrypts the data on the volume, its snapshots and the traffic between volume and instance
      with an AWS KMS key. A volume from an encrypted snapshot is always encrypted.
    `,
    Snapshots: `
      A snapshot is a copy of a volume at one moment. After the first, each snapshot stores only the
      blocks that changed. Create volumes and images from it, also in another Region or account.
    `,
    'Snapshot details': `
      The volume that the snapshot came from, its size, its encryption, its storage tier and how far
      it has come.
    `,
    'Snapshot summary': `
      Shows how many of your volumes have a recent snapshot, so that you can find those without a
      backup.
    `,
    'Create snapshot': `
      Copies a volume, or all volumes of an instance, at this moment. Data that the operating system
      has not written yet is missing, so stop the application or the instance first if you can.
    `,
    'Copy snapshot': `
      Creates a copy, for example to encrypt it or to change its key. The copy is a snapshot of its
      own.
    `,
    'Resource type': `
      Choose Volume for a snapshot of one volume. Choose Instance to take snapshots of all its
      volumes at the same moment.
    `,
    'Modify permissions': `
      Decides which AWS accounts may use the snapshot. Encrypted snapshots cannot be public. To
      share one, the other account also needs access to its KMS key.
    `,
    'Sharing options': `
      Private lets only the accounts that you name use the snapshot. Public lets everyone copy its
      data.
    `,
    'Create image': `
      Creates an AMI from this instance, with snapshots of its volumes. EC2 restarts the instance,
      so that the file systems are complete, unless you turn that off.
    `,
    'Create image from snapshot': `
      Creates an AMI whose root volume is a copy of this snapshot. The snapshot has to contain an
      operating system that can start.
    `,
    'Copy AMI': `
      Creates a copy of the image with its own snapshots, for example to encrypt it. The copy does
      not depend on the original.
    `,
    'Edit AMI permissions': `
      Decides who may launch instances from this image: only you, some accounts, or everyone. The
      snapshots of the image are shared for this purpose only.
    `,
    'Allowed AMIs': `
      Limits the images that the account may use to the providers and the criteria that you name. In
      audit mode EC2 only reports which images would be refused.
    `,
    'Advanced details': `
      Settings for special needs, such as an IAM role, the behavior at shutdown, Spot, tenancy, the
      metadata service and a script that runs at the first start.
    `,
    'User data': `
      A script or cloud-init text that runs when the instance starts for the first time. Use it to
      install and configure software. Do not put secrets in it: everyone on the instance can read
      it.
    `,
    'Metadata response hop limit': `
      How many network hops an answer of the metadata service may travel. Containers on the instance
      often need 2.
    `,
    'Purchasing option': `
      Spot Instances use spare capacity for a much lower price, but EC2 can take them back with two
      minutes notice. Without it you get an On-Demand Instance.
    `,
    'IAM instance profile': `
      Gives the applications on the instance a role, so that they can call AWS services without
      stored keys.
    `,
    'Hostname type': `
      The host name comes from the private IPv4 address or from the instance ID. The name with the
      ID also works in subnets that have only IPv6.
    `,
    'DNS Hostname': `
      Decides which DNS records exist for the host name that contains the instance ID: IPv4 (A),
      IPv6 (AAAA) or both.
    `,
    'Instance auto-recovery': `
      Moves the instance to other hardware when the hardware below it fails. The instance keeps its
      ID, its addresses and its volumes.
    `,
    'Shutdown behavior': `
      What happens when someone shuts the instance down from its operating system: it stops and can
      be started again, or it is terminated for good.
    `,
    'Stop - Hibernate behavior': `
      Hibernation writes the memory to the root volume, so that the instance goes on where it was.
      It has to be turned on at launch, and the root volume has to be encrypted and large enough.
    `,
    'Termination protection': `
      Keeps the instance from being terminated by mistake through the console, the CLI or the API.
    `,
    'Stop protection': `
      Keeps the instance from being stopped by mistake through the console, the CLI or the API.
    `,
    'Detailed CloudWatch monitoring': `
      Sends metrics every minute instead of every five. It costs extra.
    `,
    'Credit specification': `
      Burstable types collect CPU credits while they are idle and use them for peaks. Unlimited lets
      the instance go on at full speed without credits. That costs extra when the average use of a
      day is above the baseline of the type.
    `,
    'Default credit specification': `
      Burstable types collect CPU credits while they are idle and use them for peaks. This default
      applies to new instances of a family. Unlimited lets them go on without credits, which costs
      extra when the average use of a day is above the baseline of the type.
    `,
    'Placement group': `
      Decides how instances are placed on the hardware: close together for speed, or apart for
      safety.
    `,
    'EBS-optimized instance': `
      Gives the instance its own bandwidth for EBS volumes. On current types it is always on.
    `,
    'Instance bandwidth configuration': `
      Moves a part of the bandwidth of the instance from the network to EBS, or the other way.
    `,
    Tenancy: `
      Shared hardware, hardware that only your account uses (dedicated instance), or a whole
      physical server of yours (dedicated host).
    `,
    'Tenancy host ID': `
      The Dedicated Host on which the instance runs.
    `,
    'Nitro Enclave': `
      An isolated part of the instance for very sensitive data. Not even an administrator of the
      instance can look into it.
    `,
    'Nested virtualization': `
      Lets you run virtual machines inside the instance.
    `,
    'AMD SEV-SNP': `
      Encrypts the memory of the instance and lets you prove that it runs on real AMD hardware with
      this protection.
    `,
    'Metadata accessible': `
      Turns the instance metadata service on or off. Applications read their IAM credentials from
      it.
    `,
    'Metadata IPv6 endpoint': `
      Makes the metadata service available at an IPv6 address too.
    `,
    'Metadata version': `
      V2 only (token required) needs a session token for each request. It protects against
      applications that can be tricked into reading the credentials of the instance.
    `,
    'Allow tags in metadata': `
      Lets software on the instance read the tags of the instance from the metadata service.
    `,
    'CPU options': `
      Choose fewer cores, or one thread per core. That can lower the cost of software with a license
      per core, or speed up some computations. The price of the instance stays the same. A stopped
      instance can get other values later.
    `,
    'Interruption behavior': `
      What EC2 does with a Spot Instance when it needs the capacity back: terminate, stop or
      hibernate it.
    `,
    'Request type': `
      A one-time request ends with its instance. A persistent request starts a new instance after an
      interruption, until you cancel it.
    `,
    'Source template': `
      Fills the form with the settings of an existing template. The new template does not stay
      connected with it.
    `,
    'Source template version': `
      The version of the template whose settings fill the form.
    `,
    'Number of instances': `
      How many instances with these settings are started. For a group that grows and shrinks by
      itself, use an Auto Scaling group.
    `,
    'Launch templates': `
      A launch template stores the settings for new instances, so that you do not have to repeat
      them. Each change creates a new version. Auto Scaling groups and Spot requests use templates
      too.
    `,
    'Launch template': `
      The settings for new instances: the image, the type, the key pair, the network, the storage
      and more. Choose a fixed version, the default one or always the latest.
    `,
    'Auto Scaling guidance': `
      Shows which settings of the template an Auto Scaling group needs, such as the image and the
      instance type, and which ones it does not accept.
    `,
    Instances: `
      An instance is a virtual server. You pay while it runs. A stopped instance costs nothing
      except for its volumes and addresses. A terminated one is gone.
    `,
    'Instance summary': `
      The most used facts of the instance: its ID, state, type, addresses and VPC.
    `,
    'Instance details': `
      How the instance was launched: the image, the key pair, the launch time, and what happens when
      it stops or is terminated.
    `,
    'Host and placement group': `
      The tenancy and the hardware of the instance. A placement group decides how close to each other
      its instances run.
    `,
    'Instance overview': `
      The state, the addresses, the type and the network of the instance. A public IPv4 address that
      is not an Elastic IP address changes with each stop and start.
    `,
    'Status checks': `
      The system check watches the hardware and the network of AWS. The instance check watches the
      operating system. A stop and start moves the instance to other hardware, which can solve a
      problem of the system.
    `,
    'Manage CloudWatch alarms': `
      An alarm watches a metric of the instance, such as its CPU use. It can send a message, or
      stop, reboot, terminate or recover the instance.
    `,
    'Spot Requests': `
      A Spot request asks for spare EC2 capacity at a price that is up to 90% lower. EC2 can take
      the instances back with two minutes notice, so use them for work that can be interrupted.
    `,
    'Spot request': `
      The request, its state and the instance that it started. To end both, cancel the request and
      terminate the instance.
    `,
    'Create Spot Fleet request': `
      A Spot Fleet starts several instances from different types and zones until the target capacity
      is reached, and replaces those that are taken back.

      AWS recommends Auto Scaling groups or EC2 Fleet for new applications.
    `,
    'Spot Instance pricing history': `
      The Spot price of an instance type over the last 90 days in each Availability Zone. Prices
      change slowly with supply and demand.
    `,
    'Spot placement score': `
      A number from 1 to 10 that says how likely a Spot request of this size succeeds in a Region or
      zone right now. It is no promise.
    `,
    'Reserved Instances': `
      A Reserved Instance is a lower price for matching instances, in exchange for a commitment of
      one or three years. AWS recommends Savings Plans, which are more flexible.
    `,
    'Dedicated Hosts': `
      A Dedicated Host is a physical server for your account only. It lets you use software licenses
      that are bound to sockets or cores, and shows on which server an instance runs.
    `,
    'Dedicated Host': `
      The physical server, the instance family it can run, its free capacity and the instances on
      it.
    `,
    'Allocate Dedicated Host': `
      Choose the instance family, the zone and how many hosts you need. You pay for the host, not
      for the instances on it.
    `,
    'Capacity Reservations': `
      A reservation keeps capacity for an instance type in one zone for you, for as long as you
      want. You pay for it whether instances use it or not.
    `,
    'Capacity Reservation': `
      Keeps capacity for an instance type in one zone for your account. An instance can use any open
      reservation that matches, one that you name, or none.

      You pay for the reserved capacity whether instances use it or not.
    `,
    'Capacity Reservation details': `
      The instance type, the platform, the zone, the state and the end of the reservation.
    `,
    'Create Capacity Reservation': `
      Choose the instance type, the platform, the zone and the number of instances. The capacity is
      yours as soon as the reservation is active, and so are the costs.
    `,
    Capacity: `
      How many of the reserved instances are in use and how many are free.
    `,
    'Purchase Capacity Blocks for ML': `
      A Capacity Block reserves GPU instances for a fixed time in the future, for example to train a
      model. You pay the whole price in advance.
    `,
    'Elastic IP addresses': `
      A public IPv4 address that belongs to your account until you release it. It stays the same
      when you stop an instance or move the address to another one.
    `,
    'Elastic IP address': `
      The address, the instance or network interface that uses it, and its reverse DNS name.
    `,
    'Elastic IP address settings': `
      Choose the pool from which the address comes and the network border group, which limits the
      zones where it can be used.
    `,
    'Allocate Elastic IP address': `
      Takes a public IPv4 address for your account. AWS charges for every public IPv4 address, also
      when nothing uses it.
    `,
    'Associate Elastic IP address': `
      Gives the address to an instance or to a network interface. With a network interface, the
      address moves together with it.
    `,
    'Network border group': `
      The set of zones from which AWS announces the address. The address can be used only in these
      zones.
    `,
    'Network interfaces': `
      A network interface is the virtual network card of an instance, with its private addresses,
      security groups and MAC address. It can be moved from one instance to another in the same
      zone.
    `,
    'Network interface': `
      The subnet, the addresses, the security groups and the instance of this interface. Interfaces
      of AWS services, such as a load balancer, are managed by the service.
    `,
    'Interface type': `
      ENA fits most uses. An Elastic Fabric Adapter (EFA) adds direct access to the network
      hardware for clusters that compute together.
    `,
    Details: `
      The subnet decides the zone and the possible addresses of the interface. EC2 can choose the
      private address, or you name a free one.
    `,
    'Idle connection tracking timeout': `
      How long a security group remembers a connection without traffic. Shorter times free resources
      on instances with very many connections.
    `,
    'Placement groups': `
      A placement group decides how its instances are spread over the hardware: together for the
      lowest latency (cluster), in separate partitions (partition) or each on its own hardware
      (spread).
    `,
    'Create placement group': `
      Cluster places the instances close together. Partition keeps groups of instances apart, for
      systems such as Cassandra or Kafka. Spread puts each instance on its own hardware, up to seven
      per zone.
    `,
    'Recycle Bin': `
      Keeps deleted snapshots and images for some time, so that you can restore them. A retention
      rule says for how long, and which resources it covers.
    `,
    'Create retention rule': `
      Choose the type of resource and how long it stays in the Recycle Bin after it was deleted.
      With tags, the rule covers only resources that have them.
    `,
    'Edit retention rule': `
      A new period applies to resources that are deleted from now on. Those that are already in the
      Recycle Bin keep the time that they have.
    `,
    Zones: `
      The Availability Zones, Local Zones and Wavelength Zones of the Region. Local Zones and
      Wavelength Zones have to be turned on before you can use them.
    `,
    'Managed resource visibility': `
      Decides whether lists show resources that AWS services manage for you, such as instances of a
      capacity provider.
    `,
    'EC2 Serial Console access': `
      The serial console connects you to an instance also when its network does not work, for
      example to repair the boot configuration. It has to be allowed for the account first.
    `,
    'EBS encryption': `
      With this setting every new volume and snapshot copy in the Region is encrypted. You can
      choose the key. Existing volumes do not change.
    `,
    'Block public access for AMIs': `
      Refuses to make an image of the account public in this Region. Images that are public already
      stay public.
    `,
    'Block public access for EBS snapshots': `
      Refuses to make snapshots public. You can block all sharing with everyone, or only new
      sharing.
    `,
    'IMDS defaults': `
      The settings of the instance metadata service for new instances in the Region, unless the
      launch or the image says otherwise. Requiring version 2 (IMDSv2) is safer.
    `,
    'Load balancer IP address type': `
      IPv4 only, or dualstack for clients with IPv4 and IPv6. The subnets need a matching range of
      addresses.
    `,
    Scheme: `
      An internet-facing load balancer has public addresses and serves clients on the internet. An
      internal one has private addresses and serves clients inside the VPC. The scheme cannot be
      changed later.
    `,
    'Application Load Balancer': `
      Works with HTTP and HTTPS. It can send requests to different targets by host name, path,
      header or method.
    `,
    'Network Load Balancer': `
      Works with TCP, UDP and TLS. It handles millions of connections with very low latency and has
      a fixed IP address in each zone.
    `,
    'Gateway Load Balancer': `
      Sends all traffic through a group of virtual appliances, such as firewalls, before it goes on.
    `,
    'Classic Load Balancer': `
      The first generation, for existing applications only. Use another type for something new.
    `,
    'Create Application Load Balancer': `
      Works with HTTP and HTTPS and can send requests to different targets by host name, path,
      header or method. It needs subnets in at least two Availability Zones and a target group.
    `,
    'Create Network Load Balancer': `
      Works with TCP, UDP and TLS, with very low latency and a fixed IP address in each zone. It
      needs a target group for each listener.
    `,
    'Create Gateway Load Balancer': `
      Sends all traffic through a group of virtual appliances, such as firewalls. The appliances are
      the targets of a group that uses the GENEVE protocol.
    `,
    'Create Classic Load Balancer': `
      The first generation of load balancers, for existing applications only. Use an Application or
      a Network Load Balancer for something new.
    `,
    'Network mapping': `
      The load balancer gets an address in each subnet that you choose and sends traffic to targets
      in these zones. An Application Load Balancer needs subnets in two or more zones.
    `,
    'Listeners and routing': `
      A listener waits for connections on a protocol and a port. Its rules decide which target group
      gets a request.
    `,
    'IP listener routing': `
      A Gateway Load Balancer has one listener for all IP traffic. It sends every packet to the
      target group of appliances.
    `,
    'Default action': `
      What the listener does with a request that no other rule matches: send it to target groups,
      redirect it, or answer with a fixed text.
    `,
    'Forward to target group': `
      Sends the request to one target group, or to several with a weight each, for example to try a
      new version with a small share of the traffic.
    `,
    'Redirect protocol': `
      Sends the client to another address, for example from HTTP to HTTPS.
    `,
    'Response code': `
      Answers the request without a target. The code is a 2XX, 4XX or 5XX code, and the body is up
      to 1,024 characters.
    `,
    'Target group stickiness': `
      Keeps a client on the same target group for some time when a rule has several.
    `,
    'Secure listener settings': `
      The security policy names the TLS versions and ciphers that clients may use. The certificate
      proves the identity of your domain.
    `,
    'Mutual authentication': `
      The load balancer also asks the client for a certificate. It can check it with a trust store,
      or pass it on to the target without a check.
    `,
    'Trust stores': `
      A trust store holds the certificates of the authorities that you accept for client
      certificates. Listeners with mutual authentication use it.
    `,
    'Create trust store': `
      Choose the CA bundle, a PEM file in a bucket with the certificates of the authorities that you
      trust.
    `,
    'Target groups': `
      A target group is a set of instances, IP addresses, Lambda functions or load balancers that
      receive the requests of a listener. Its health check finds the targets that work.
    `,
    'Optimize with service integrations': `
      Connects other AWS services with the load balancer, such as CloudFront, WAF for protection
      against attacks, or Global Accelerator for a faster way through the network.
    `,
    'Auto Scaling groups': `
      A group keeps a number of instances running and replaces those that fail. Scaling policies
      change the number with the load.
    `,
    'Auto Scaling group details': `
      The minimum, desired and maximum number of instances, the launch template and the network of
      the group.
    `,
    'Choose launch template or configuration': `
      The launch template says how new instances look. Choose a fixed version, or always the latest
      or the default one. Launch configurations are an older form without new features.
    `,
    'Choose instance launch options': `
      The network of the instances, and which types and purchase options the group may use. A mix of
      types and Spot Instances lowers the cost.
    `,
    'Integrate with other services': `
      Connects the group with a load balancer, a VPC Lattice service or Amazon Application Recovery
      Controller, and sets the health checks.
    `,
    'Configure group size and scaling': `
      The desired capacity is the number of instances that the group keeps. A scaling policy changes
      it between the minimum and the maximum.
    `,
    'Group size': `
      The number of instances that the group keeps running. It counts instances, vCPUs or memory,
      depending on the type of the desired capacity.
    `,
    Scaling: `
      The limits between which the group may change its size, and whether a target tracking policy
      does so by itself.
    `,
    'Automatic scaling': `
      Dynamic policies react to a metric. Predictive policies learn from the past and act before the
      load comes. Scheduled actions change the size at a given time.
    `,
    'Create dynamic scaling policy': `
      Target tracking keeps a metric near a value, like a thermostat. Step and simple scaling add or
      remove instances when a CloudWatch alarm goes off.
    `,
    'Edit dynamic scaling policy': `
      Target tracking keeps a metric near a value, like a thermostat. Step and simple scaling add or
      remove instances when a CloudWatch alarm goes off.
    `,
    'Create predictive scaling policy': `
      Predictive scaling learns the daily and weekly pattern of a metric and starts instances before
      the load comes. Start with the forecast only, to see whether it is right.
    `,
    'Edit predictive scaling policy': `
      Predictive scaling learns the daily and weekly pattern of a metric and starts instances before
      the load comes. Start with the forecast only, to see whether it is right.
    `,
    'Metric type': `
      The metric that the policy keeps near the target value, such as the average CPU use or the
      number of requests per target.
    `,
    'Instance warmup': `
      The time that a new instance needs before its metrics count. It keeps the group from starting
      more instances than it needs.
    `,
    'Instance maintenance policy': `
      Decides whether the group starts a new instance before or after it ends the old one when it
      replaces instances.
    `,
    'Health checks': `
      The group replaces an instance that fails its check. EC2 checks are always on. ELB checks also
      ask the load balancer whether the application answers.
    `,
    'Suspended processes': `
      The group does not run a process while it is suspended. Suspend one to look into a problem
      without the group replacing or adding instances.
    `,
    'Load balancing': `
      The group registers its instances with these target groups or load balancers, and takes them
      out again when they end.
    `,
    'Add notifications': `
      Sends a message to an SNS topic when the group starts or ends an instance, or fails to do so.
    `,
  },
};
