// The fixtures the harness dry runs at each Pod Security level. Each is a
// pod, or a workload with a pod template, that differs from a pod meeting the
// restricted profile in one setting, and names the Pod Security checks that
// setting exercises. expect gives what Pod Security Admission does with it at
// each level, and podSecuritySince the Kubernetes release from which it does
// so, for a case a later release of the Pod Security Standards changed.

const IMAGE = "busybox:1.37";

// restrictedPod returns a pod that meets the restricted profile.
function restrictedPod(name) {
  return {
    apiVersion: "v1",
    kind: "Pod",
    metadata: { name },
    spec: {
      securityContext: { runAsNonRoot: true, runAsUser: 1000, seccompProfile: { type: "RuntimeDefault" } },
      containers: [
        {
          name: "main",
          image: IMAGE,
          securityContext: { allowPrivilegeEscalation: false, capabilities: { drop: ["ALL"] } },
        },
      ],
    },
  };
}

// windowsPod returns a Windows pod that meets the restricted profile, which
// exempts Windows pods from the Linux-only checks. The API server refuses a
// Windows pod that sets a Linux-only field.
function windowsPod(name) {
  return {
    apiVersion: "v1",
    kind: "Pod",
    metadata: { name },
    spec: {
      os: { name: "windows" },
      securityContext: { runAsNonRoot: true, windowsOptions: { runAsUserName: "ContainerUser" } },
      containers: [{ name: "main", image: "mcr.microsoft.com/windows/nanoserver:ltsc2022" }],
    },
  };
}

// pod returns a fixture for a pod built by base and changed by change, which
// is given the pod's spec and its one container.
function pod(name, checks, expect, change, { base = restrictedPod, podSecuritySince } = {}) {
  const manifest = base(name);
  change(manifest.spec, manifest.spec.containers[0]);
  return { name, kind: "Pod", checks, expect, ...(podSecuritySince && { podSecuritySince }), manifest };
}

const both = (verdict) => ({ baseline: verdict, restricted: verdict });
const ADMITTED = both("admitted");
const DENIED = both("denied");
const RESTRICTED_ONLY = { baseline: "admitted", restricted: "denied" };

const POD_FIXTURES = [
  // privileged
  pod("privileged-false", ["privileged"], ADMITTED, (_, c) => {
    c.securityContext.privileged = false;
  }),
  pod("privileged", ["privileged"], DENIED, (_, c) => {
    // The API server refuses a privileged container that sets
    // allowPrivilegeEscalation to false.
    delete c.securityContext.allowPrivilegeEscalation;
    c.securityContext.privileged = true;
  }),

  // hostNamespaces
  pod("host-namespaces-false", ["hostNamespaces"], ADMITTED, (s) => {
    Object.assign(s, { hostNetwork: false, hostPID: false, hostIPC: false });
  }),
  pod("host-network", ["hostNamespaces"], DENIED, (s) => {
    s.hostNetwork = true;
  }),
  pod("host-pid", ["hostNamespaces"], DENIED, (s) => {
    s.hostPID = true;
  }),

  // hostPathVolumes and restrictedVolumes
  pod("host-path-volume", ["hostPathVolumes", "restrictedVolumes"], DENIED, (s) => {
    s.volumes = [{ name: "data", hostPath: { path: "/tmp" } }];
  }),
  pod("empty-dir-volume", ["hostPathVolumes", "restrictedVolumes"], ADMITTED, (s) => {
    s.volumes = [{ name: "data", emptyDir: {} }];
  }),
  pod("image-volume", ["restrictedVolumes"], ADMITTED, (s) => {
    s.volumes = [{ name: "data", image: { reference: IMAGE, pullPolicy: "IfNotPresent" } }];
  }),
  pod("csi-volume", ["restrictedVolumes"], ADMITTED, (s) => {
    s.volumes = [{ name: "data", csi: { driver: "inline.storage.kubernetes.io" } }];
  }),
  pod("ephemeral-volume", ["restrictedVolumes"], ADMITTED, (s) => {
    s.volumes = [
      {
        name: "data",
        ephemeral: { volumeClaimTemplate: { spec: { accessModes: ["ReadWriteOnce"], resources: { requests: { storage: "1Gi" } } } } },
      },
    ];
  }),
  pod("nfs-volume", ["restrictedVolumes"], RESTRICTED_ONLY, (s) => {
    s.volumes = [{ name: "data", nfs: { server: "nfs.example.test", path: "/" } }];
  }),

  // hostPorts
  pod("host-port-zero", ["hostPorts"], ADMITTED, (_, c) => {
    c.ports = [{ containerPort: 8080, hostPort: 0 }];
  }),
  pod("host-port", ["hostPorts"], DENIED, (_, c) => {
    c.ports = [{ containerPort: 8080, hostPort: 8080 }];
  }),

  // capabilities_baseline and capabilities_restricted
  pod("add-net-bind-service", ["capabilities_baseline", "capabilities_restricted"], ADMITTED, (_, c) => {
    c.securityContext.capabilities.add = ["NET_BIND_SERVICE"];
  }),
  pod("add-chown", ["capabilities_baseline", "capabilities_restricted"], RESTRICTED_ONLY, (_, c) => {
    c.securityContext.capabilities.add = ["CHOWN"];
  }),
  pod("add-net-admin", ["capabilities_baseline", "capabilities_restricted"], DENIED, (_, c) => {
    c.securityContext.capabilities.add = ["NET_ADMIN"];
  }),
  pod("add-empty-capability", ["capabilities_baseline"], DENIED, (_, c) => {
    c.securityContext.capabilities.add = [""];
  }),
  pod("capabilities-not-dropped", ["capabilities_restricted"], RESTRICTED_ONLY, (_, c) => {
    delete c.securityContext.capabilities;
  }),
  pod("drop-all-twice", ["capabilities_restricted"], ADMITTED, (_, c) => {
    c.securityContext.capabilities.drop = ["ALL", "ALL"];
  }),

  // appArmorProfile
  pod("apparmor-runtime-default", ["appArmorProfile"], ADMITTED, (_, c) => {
    c.securityContext.appArmorProfile = { type: "RuntimeDefault" };
  }),
  pod("apparmor-unconfined", ["appArmorProfile"], DENIED, (s) => {
    s.securityContext.appArmorProfile = { type: "Unconfined" };
  }),

  // seLinuxOptions
  pod("selinux-container-engine-t", ["seLinuxOptions"], ADMITTED, (s) => {
    s.securityContext.seLinuxOptions = { type: "container_engine_t" };
  }),
  pod("selinux-spc-t", ["seLinuxOptions"], DENIED, (s) => {
    s.securityContext.seLinuxOptions = { type: "spc_t" };
  }),
  pod("selinux-user", ["seLinuxOptions"], DENIED, (s) => {
    s.securityContext.seLinuxOptions = { user: "system_u" };
  }),

  // procMount and procMount_restricted
  pod("proc-mount-default", ["procMount", "procMount_restricted"], ADMITTED, (_, c) => {
    c.securityContext.procMount = "Default";
  }),
  pod(
    "proc-mount-unmasked-user-namespace",
    ["procMount", "procMount_restricted"],
    RESTRICTED_ONLY,
    (s, c) => {
      s.hostUsers = false;
      c.securityContext.procMount = "Unmasked";
    },
    { podSecuritySince: "1.35" },
  ),

  // seccompProfile_baseline and seccompProfile_restricted
  pod("seccomp-localhost", ["seccompProfile_baseline", "seccompProfile_restricted"], ADMITTED, (s, c) => {
    delete s.securityContext.seccompProfile;
    c.securityContext.seccompProfile = { type: "Localhost", localhostProfile: "profiles/audit.json" };
  }),
  pod("seccomp-container-only", ["seccompProfile_restricted"], ADMITTED, (s, c) => {
    delete s.securityContext.seccompProfile;
    c.securityContext.seccompProfile = { type: "RuntimeDefault" };
  }),
  pod("seccomp-unset", ["seccompProfile_baseline", "seccompProfile_restricted"], RESTRICTED_ONLY, (s) => {
    delete s.securityContext.seccompProfile;
  }),
  pod("seccomp-unconfined", ["seccompProfile_baseline", "seccompProfile_restricted"], DENIED, (s) => {
    s.securityContext.seccompProfile = { type: "Unconfined" };
  }),

  // sysctls
  pod("sysctl-ip-unprivileged-port-start", ["sysctls"], ADMITTED, (s) => {
    s.securityContext.sysctls = [{ name: "net.ipv4.ip_unprivileged_port_start", value: "1024" }];
  }),
  pod("sysctl-tcp-keepalive-time", ["sysctls"], ADMITTED, (s) => {
    s.securityContext.sysctls = [{ name: "net.ipv4.tcp_keepalive_time", value: "7200" }];
  }),
  pod("sysctl-kernel-msgmax", ["sysctls"], DENIED, (s) => {
    s.securityContext.sysctls = [{ name: "kernel.msgmax", value: "65536" }];
  }),

  // windowsHostProcess, and the restricted checks Windows pods are exempt from
  pod(
    "windows-pod",
    ["windowsHostProcess", "allowPrivilegeEscalation", "capabilities_restricted", "seccompProfile_restricted"],
    ADMITTED,
    () => {},
    { base: windowsPod },
  ),
  pod(
    "windows-host-process",
    ["windowsHostProcess"],
    DENIED,
    (s) => {
      s.hostNetwork = true;
      s.securityContext.windowsOptions.hostProcess = true;
    },
    { base: windowsPod },
  ),

  // hostProbesAndHostLifecycle
  pod("probe-without-host", ["hostProbesAndHostLifecycle"], ADMITTED, (_, c) => {
    c.livenessProbe = { httpGet: { path: "/", port: 8080 } };
  }),
  pod("probe-with-host", ["hostProbesAndHostLifecycle"], DENIED, (_, c) => {
    c.livenessProbe = { httpGet: { host: "10.0.0.1", path: "/", port: 8080 } };
  }),
  pod("lifecycle-with-host", ["hostProbesAndHostLifecycle"], DENIED, (_, c) => {
    c.lifecycle = { postStart: { httpGet: { host: "10.0.0.1", path: "/", port: 8080 } } };
  }),

  // allowPrivilegeEscalation
  pod("privilege-escalation-false", ["allowPrivilegeEscalation"], ADMITTED, () => {}),
  pod("privilege-escalation-unset", ["allowPrivilegeEscalation"], RESTRICTED_ONLY, (_, c) => {
    delete c.securityContext.allowPrivilegeEscalation;
  }),

  // runAsNonRoot
  pod("run-as-non-root-container", ["runAsNonRoot"], ADMITTED, (s, c) => {
    delete s.securityContext.runAsNonRoot;
    c.securityContext.runAsNonRoot = true;
  }),
  pod("run-as-non-root-unset", ["runAsNonRoot"], RESTRICTED_ONLY, (s) => {
    delete s.securityContext.runAsNonRoot;
  }),
  pod("pod-run-as-non-root-false", ["runAsNonRoot"], RESTRICTED_ONLY, (s, c) => {
    s.securityContext.runAsNonRoot = false;
    c.securityContext.runAsNonRoot = true;
  }),
  pod(
    "run-as-non-root-false-user-namespace",
    ["runAsNonRoot"],
    ADMITTED,
    (s) => {
      s.hostUsers = false;
      s.securityContext.runAsNonRoot = false;
    },
    { podSecuritySince: "1.35" },
  ),

  // runAsUser
  pod("run-as-user-1000", ["runAsUser"], ADMITTED, () => {}),
  pod("run-as-user-zero", ["runAsUser"], RESTRICTED_ONLY, (s) => {
    s.securityContext.runAsUser = 0;
  }),
  pod(
    "run-as-user-zero-user-namespace",
    ["runAsUser"],
    ADMITTED,
    (s) => {
      s.hostUsers = false;
      s.securityContext.runAsUser = 0;
    },
    { podSecuritySince: "1.35" },
  ),
];

// workload returns a fixture for a workload of kind whose pod template is
// the pod of fixture name, which Kyverno is expected to treat as the pod.
function workload(kind, apiVersion, fixtureName, wrap) {
  const source = POD_FIXTURES.find((f) => f.name === fixtureName);
  const name = `${kind.toLowerCase()}-${fixtureName}`;
  const template = { metadata: { labels: { app: name } }, spec: structuredClone(source.manifest.spec) };
  return {
    name,
    kind,
    checks: source.checks,
    expect: source.expect,
    manifest: { apiVersion, kind, metadata: { name }, spec: wrap(template, name) },
  };
}

const deployment = (template, name) => ({ selector: { matchLabels: { app: name } }, template });

const WORKLOAD_FIXTURES = [
  workload("Deployment", "apps/v1", "privileged", deployment),
  // The policies that match pods alone reach workloads through Kyverno's
  // autogen, which these check.
  workload("Deployment", "apps/v1", "probe-with-host", deployment),
  workload("Deployment", "apps/v1", "apparmor-unconfined", deployment),
  workload("Deployment", "apps/v1", "proc-mount-unmasked-user-namespace", deployment),
  workload("CronJob", "batch/v1", "run-as-user-zero", (template) => ({
    schedule: "0 0 * * *",
    jobTemplate: { spec: { template: { ...template, spec: { ...template.spec, restartPolicy: "Never" } } } },
  })),
  workload("ReplicationController", "v1", "nfs-volume", (template, name) => ({
    selector: { app: name },
    template,
  })),
];

export const FIXTURES = [...POD_FIXTURES, ...WORKLOAD_FIXTURES];
