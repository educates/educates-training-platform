import assert from "node:assert/strict";
import { test } from "node:test";
import { VERSION_3, VERSION_4, platformFromCrds } from "./platforms.mjs";

// crds lists CRD names as 'kubectl get crds -o name' prints them.
function crds(...names) {
  return names.map((n) => `customresourcedefinition.apiextensions.k8s.io/${n}\n`).join("");
}

test("a cluster with the EducatesClusterConfig CRD runs version 4", () => {
  assert.equal(
    platformFromCrds(crds("educatesclusterconfigs.config.educates.dev", "trainingportals.training.educates.dev", "workshops.training.educates.dev")),
    VERSION_4,
  );
});

test("a cluster with the training CRDs but no EducatesClusterConfig CRD runs 3.x", () => {
  assert.equal(platformFromCrds(crds("certificates.cert-manager.io", "trainingportals.training.educates.dev", "workshops.training.educates.dev")), VERSION_3);
});

test("a cluster with neither runs no Educates", () => {
  const message = /no Educates install: the cluster has neither the EducatesClusterConfig CRD nor the TrainingPortal CRD/;
  assert.throws(() => platformFromCrds(crds("certificates.cert-manager.io")), message);
  assert.throws(() => platformFromCrds(""), message);
});

test("a platform is recorded in a report by its major version", () => {
  assert.equal(JSON.stringify({ platform: VERSION_4 }), '{"platform":"4"}');
  assert.equal(JSON.stringify({ platform: VERSION_3 }), '{"platform":"3"}');
});

test("a version 4 install's version is the session-manager chart version its SessionManager records", () => {
  assert.deepEqual(VERSION_4.installVersion({ installedVersion: "4.0.0-alpha.1", cliVersion: "labs-dev" }), {
    version: "4.0.0-alpha.1",
    from: "the SessionManager's status.installedVersion",
  });
});

test("a version 4 install whose SessionManager records no version counts as 4.0", () => {
  for (const installedVersion of [undefined, "", "latest"]) {
    assert.deepEqual(VERSION_4.installVersion({ installedVersion, cliVersion: "labs-dev" }), {
      version: "4.0",
      from: "the platform, as the SessionManager's status.installedVersion holds no version",
    });
  }
});

test("a 3.x install's version is that of the 3.x CLI driving it", () => {
  assert.deepEqual(VERSION_3.installVersion({ cliVersion: "3.8.0" }), { version: "3.8.0", from: "the 3.x CLI's version, as a 3.x install records none" });
});

test("a 3.x install driven by another CLI than a 3.x one is refused", () => {
  for (const cliVersion of ["4.0.0-alpha.13", "labs-dev", ""]) {
    assert.throws(
      () => VERSION_3.installVersion({ cliVersion, cli: "/path/to/educates" }),
      /the cluster runs Educates 3\.x, which the 3\.x CLI of its release drives: pass it with --cli; \/path\/to\/educates reports /,
    );
  }
});

test("a 3.x install takes the run's website theme only when its configuration names the theme's Secret", () => {
  const named = { themeDataRefs: [{ name: "session-acceptance-theme", namespace: "session-acceptance-theme" }] };
  assert.doesNotThrow(() => VERSION_3.themeNaming.checkInstall(named, "session-acceptance-theme"));
  for (const themeDataRefs of [[], [{ name: "session-acceptance-theme", namespace: "default" }]]) {
    assert.throws(
      () => VERSION_3.themeNaming.checkInstall({ themeDataRefs }, "session-acceptance-theme"),
      /the 3\.x install configuration names no website theme session-acceptance-theme in websiteStyling\.themeDataRefs/,
    );
  }
});

test("a version 4 install takes the run's website theme without a check, since the run names it in the SessionManager", () => {
  assert.doesNotThrow(() => VERSION_4.themeNaming.checkInstall({ themeDataRefs: null }, "session-acceptance-theme"));
});
