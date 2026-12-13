import { PaatamError } from "./index.ts";

export const SUPPORTED_DESKTOPS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  aws: Object.freeze(["workspaces", "ec2"]),
  azure: Object.freeze(["avd", "compute"]),
  gcp: Object.freeze(["compute"]),
  oracle: Object.freeze(["compute"])
});

export interface DesktopSpec {
  name: string;
  cloud: string;
  type: string;
  region: string;
  zone?: string;
  [key: string]: unknown;
}

const SECRET_KEYS = ["password", "secret", "access_key", "accessKey", "token", "private_key", "client_secret"];

export interface DirectDesktopSpec extends DesktopSpec {
  address?: string;
  workspaceId?: string;
  resourceId?: string;
  projectId?: string;
}

export interface CloudConfigInput {
  desktops?: DirectDesktopSpec[];
}

export interface CloudConfig {
  desktops: DirectDesktopSpec[];
}

export interface DirectConnection {
  desktop: string;
  cloud: string;
  type: string;
  region: string;
  provisioned: true;
  method: string;
  connectionUrl: string;
  signIn: string;
}

export interface DirectDesktopSummary {
  name: string;
  cloud: string;
  type: string;
  region: string;
  direct: true;
}

export function validateDirectDesktopSpec(spec: DirectDesktopSpec): DirectDesktopSpec {
  if (!spec || typeof spec !== "object") {
    throw new PaatamError("Desktop spec must be an object", "INVALID_DESKTOP");
  }
  for (const field of ["name", "cloud", "type", "region"] as const) {
    if (!spec[field] || typeof spec[field] !== "string") {
      throw new PaatamError(`Desktop spec requires ${field}`, "INVALID_DESKTOP");
    }
  }
  const types = SUPPORTED_DESKTOPS[spec.cloud];
  if (!types) throw new PaatamError(`Unsupported cloud: ${spec.cloud}`, "UNSUPPORTED_CLOUD");
  if (!types.includes(spec.type)) {
    throw new PaatamError(`Unsupported desktop type ${spec.type} for ${spec.cloud}`, "UNSUPPORTED_DESKTOP");
  }
  for (const key of Object.keys(spec)) {
    if (SECRET_KEYS.some((secret) => key.toLowerCase().includes(secret))) {
      throw new PaatamError(`Desktop spec must not contain credentials (${key}); sign in with your cloud provider instead`, "INVALID_DESKTOP");
    }
  }
  return spec;
}

/**
 * Direct cloud connection.
 *
 * This is for a desktop that already exists. Paatam does not create,
 * start, or provision anything here. It only returns the provider's
 * own sign-in / web-client link for that desktop, so the user signs
 * in with their own cloud account and connects directly.
 *
 * The host app (or the user, in a browser) opens connectionUrl. Paatam
 * never receives the user's cloud password, and never performs the
 * sign-in itself.
 */
export function getDirectConnection(spec: DirectDesktopSpec): DirectConnection {
  const desktop = validateDirectDesktopSpec(spec);
  const base = {
    desktop: desktop.name,
    cloud: desktop.cloud,
    type: desktop.type,
    region: desktop.region,
    provisioned: true as const
  };

  switch (`${desktop.cloud}/${desktop.type}`) {
    case "aws/workspaces":
      return {
        ...base,
        method: "web-client",
        connectionUrl: "https://clients.amazonworkspaces.com/webclient/",
        signIn: "Sign in with your own AWS WorkSpaces account."
      };
    case "aws/ec2":
      return {
        ...base,
        method: desktop.address ? "dcv-web" : "aws-console",
        connectionUrl: desktop.address
          ? `https://${desktop.address}:8443`
          : "https://console.aws.amazon.com/ec2/",
        signIn: desktop.address
          ? "Sign in with your own EC2 / NICE DCV account."
          : "Sign in with your own AWS account, pick the instance, and connect."
      };
    case "azure/avd": {
      const direct = desktop.workspaceId && desktop.resourceId
        ? `https://windows.cloud.microsoft/webclient/avd/${desktop.workspaceId}/${desktop.resourceId}`
        : "https://windows.cloud.microsoft/";
      return {
        ...base,
        method: "windows-app-web",
        connectionUrl: direct,
        signIn: "Sign in with your own Microsoft Entra account, then open the desktop."
      };
    }
    case "azure/compute":
      return {
        ...base,
        method: "windows-app-web",
        connectionUrl: "https://windows.cloud.microsoft/",
        signIn: "Sign in with your own Microsoft Entra account, then open the Windows VM."
      };
    case "gcp/compute":
      return {
        ...base,
        method: desktop.address ? "iap-ssh" : "gcp-console",
        connectionUrl: desktop.address
          ? `https://ssh.cloud.google.com/projects/${desktop.projectId ?? ""}/zones/${desktop.zone ?? `${desktop.region}-a`}/instances/${desktop.name}`
          : "https://console.cloud.google.com/compute/instances",
        signIn: "Sign in with your own Google Cloud account."
      };
    case "oracle/compute":
      return {
        ...base,
        method: "oci-console",
        connectionUrl: "https://cloud.oracle.com/compute/instances",
        signIn: "Sign in with your own Oracle Cloud account, then open the instance."
      };
    default:
      throw new PaatamError(`No direct connection for ${desktop.cloud}/${desktop.type}`, "UNSUPPORTED_DESKTOP");
  }
}

export function loadCloudConfig(config?: { cloud?: CloudConfigInput }): CloudConfig {
  const cloud = config?.cloud;
  if (!cloud) return { desktops: [] };
  if (!Array.isArray(cloud.desktops)) {
    throw new PaatamError("paatam.json cloud.desktops must be an array", "INVALID_CONFIG");
  }
  return { desktops: cloud.desktops.map(validateDirectDesktopSpec) };
}

export class DirectCloudManager {
  cloud: CloudConfig;

  constructor({ config }: { config?: { cloud?: CloudConfigInput } } = {}) {
    this.cloud = loadCloudConfig(config);
  }

  list(): DirectDesktopSummary[] {
    return this.cloud.desktops.map(({ name, cloud, type, region }) => ({
      name, cloud, type, region, direct: true as const
    }));
  }

  get(name: string): DirectDesktopSpec {
    const desktop = this.cloud.desktops.find((item) => item.name === name);
    if (!desktop) throw new PaatamError(`Unknown cloud desktop: ${name}`, "UNKNOWN_DESKTOP");
    return desktop;
  }

  connect(name: string): DirectConnection {
    return getDirectConnection(this.get(name));
  }
}

export function createDirectCloudManager(config?: { cloud?: CloudConfigInput }): DirectCloudManager {
  return new DirectCloudManager({ config });
}
