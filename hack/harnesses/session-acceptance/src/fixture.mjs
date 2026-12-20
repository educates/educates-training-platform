// Running one fixture: a session requested, checked, walked and held as an
// attendee would, and its result.

import fs from "node:fs";
import path from "node:path";
import { actionIconProblems, checkActionIcons } from "./action-icons.mjs";
import { actionsMenuStep } from "./actions-menu.mjs";
import { barTooltipsStep } from "./bar-tooltips.mjs";
import { actionResultProblems, matchActionResults } from "./actions.mjs";
import { PortalClient, holdConsole, newFixtureLog, openDashboard, preferLightScheme, screenshot, walkInstructions } from "./browser.mjs";
import { consoleLog, kubectlChecks, tunnelCheck, waitForSessionPod } from "./checks.mjs";
import { copyPasteProblems, runCopyPaste } from "./copypaste.mjs";
import { colorModesStep } from "./color-modes.mjs";
import { checkHeaderTitles, headerTitleProblems } from "./header-titles.mjs";
import { portalColorModesStep } from "./portal-color-modes.mjs";
import { checkPortalTokens } from "./portal-tokens.mjs";
import { workshopName } from "./portal.mjs";
import { fixtureProbes, probeChecks, probeProblems, probeSender, sendFromHost, sendFromSession } from "./probes.mjs";
import { expectedLineChecks, expectedLineProblems } from "./terminal.mjs";
import { terminalThemeStep } from "./terminal-theme.mjs";
import { DASHBOARD_STYLESHEET, PORTAL_STYLESHEET, checkTheme, themeOutcome } from "./theme.mjs";
import { checkThemeTokens, themeTokenProblems } from "./theme-tokens.mjs";
import { sleep } from "./timing.mjs";
import { websocketChecks, websocketProblems } from "./websockets.mjs";

// Session requests are spaced out: the portal has failed a request made in
// the same second as others with "database is locked".
let lastRequest = 0;
async function spacedRequest(fn) {
  const wait = lastRequest + 10_000 - Date.now();
  lastRequest = Math.max(Date.now(), lastRequest + 10_000);
  if (wait > 0) await sleep(wait);
  return fn();
}

export async function runFixture(h, fixture) {
  const dir = path.join(h.outDir, fixture.name);
  fs.mkdirSync(dir, { recursive: true });
  const log = newFixtureLog(dir);
  const say = (message) => h.say(`[${fixture.name}] ${message}`);
  const spec = h.workshops[fixture.name]?.spec?.session?.applications ?? {};
  const result = {
    fixture: fixture.name,
    summary: fixture.summary,
    features: {
      console: !!spec.console?.enabled,
      vcluster: !!spec.vcluster?.enabled,
      tunnel: !!(spec.sshd?.enabled && spec.sshd?.tunnel?.enabled),
      terminalCopyPaste: fixture.terminalCopyPaste,
      websockets: fixture.websockets,
      probes: fixture.probes.length > 0,
      actionIcons: fixture.actionIcons.length > 0,
      headerTitles: fixture.headerTitles.length > 0,
      colorModes: !!fixture.colorModes,
      actionsMenu: fixture.actionsMenu,
      barTooltips: fixture.barTooltips,
      mirror: !!h.mirror,
    },
    problems: [],
    notes: [],
  };
  // A probe's URL names the session, whose namespace is named after it, and
  // until the session is requested it keeps the session's variables. A probe
  // from the session runs in a page of the fixture's browser context, which
  // holds the portal's login from opening the dashboard.
  const probesFor = (session) =>
    probeChecks({
      probes: fixtureProbes(fixture.probes, {
        session_name: session,
        session_namespace: session,
        ingress_domain: h.cluster.domain,
        ingress_protocol: h.cluster.protocol,
      }),
      send: probeSender({
        host: (url, options) => sendFromHost(h.cluster, url, options),
        session: (url, options) => sendFromSession(newPage, url, options),
      }),
      log,
    });
  let probes = probesFor();
  // reportProbes puts the probes' results in the fixture's result, with a
  // problem for each that failed.
  const reportProbes = () => {
    result.probes = probes.results;
    result.problems.push(...probeProblems(result.probes));
  };
  const started = Date.now();
  const finish = () => {
    // A fixture that failed before it sent its probes records each of them
    // as not sent, and failed.
    if (result.features.probes && !result.probes) {
      probes.abandon();
      reportProbes();
    }
    result.seconds = Math.round((Date.now() - started) / 1000);
    result.passed = result.problems.length === 0;
    fs.writeFileSync(path.join(dir, "result.json"), JSON.stringify(result, null, 2));
    say(result.passed ? "passed" : `failed: ${result.problems.length} problem(s)`);
    return result;
  };
  // A fixture the run could not deploy fails without a session.
  const undeployed = h.undeployed?.get(fixture.name);
  if (undeployed) {
    result.problems.push(undeployed);
    return finish();
  }
  // The copy and paste step drives a browser of its own: the clipboard is
  // the browser's, and other fixtures' walks click copy actions.
  const ownProfile = path.join(h.outDir, `chrome-profile-${fixture.name}`);
  const ownBrowser = result.features.terminalCopyPaste ? await h.launchBrowser(ownProfile) : null;
  const context = await (ownBrowser ?? h.browser).createBrowserContext();
  const pages = new Set();
  // Pages an action opens, and dialogs, block a headless page: close them.
  // The harness's own pages are known by the time the delay ends.
  context.on("targetcreated", async (target) => {
    const p = await target.page().catch(() => null);
    if (!p) return;
    await sleep(2000);
    if (!pages.has(p)) {
      log("popup-closed", { url: target.url().split("?")[0] });
      await p.close().catch(() => {});
    }
  });
  const newPage = async () => {
    const p = await context.newPage();
    pages.add(p);
    await preferLightScheme(p);
    p.on("dialog", async (d) => {
      log("dialog-dismissed", { type: d.type(), message: d.message().slice(0, 120) });
      await d.dismiss().catch(() => {});
    });
    p.on("console", (m) => {
      if (m.type() === "error") log("page-console-error", { text: m.text().slice(0, 300) });
    });
    return p;
  };

  let portal = null;
  try {
    const apiPage = await newPage();
    portal = new PortalClient(apiPage, h.portalUrl, h.credentials);
    await portal.open();
    result.theme = { portal: await checkTheme(apiPage, PORTAL_STYLESHEET, h.theme.marker) };
    log("theme-portal", result.theme.portal);
    const environment = await portal.environmentFor(workshopName(h.portal, fixture));
    result.environment = environment;
    if (h.cluster.platform.themeTokens) result.problems.push(...themeTokenProblems((result.portalTokens = await checkPortalTokens({ browser: context.browser(), portalUrl: h.portalUrl, log }))));

    let request;
    for (let attempt = 1; ; attempt++) {
      request = await spacedRequest(() => portal.requestSession(environment));
      if (request.status === 200 || request.status < 500 || attempt === 3) break;
      result.notes.push(`session request attempt ${attempt} answered HTTP ${request.status}: ${request.body.slice(0, 120)}`);
      log("request-retry", { attempt, status: request.status, body: request.body.slice(0, 300) });
    }
    if (request.status !== 200) throw new Error(`session request failed: HTTP ${request.status} ${request.body.slice(0, 200)}`);
    const details = request.details;
    result.session = details.name;
    probes = probesFor(details.name);
    log("session-requested", { name: details.name, environment, workshop: details.workshop });
    say(`session ${details.name} requested`);

    // The session's pod is watched while the dashboard opens: the portal's
    // session page deletes a session that has not started within two
    // minutes, and a pod that can't pull its image is reported as such
    // before then, not as a dashboard that never showed.
    const page = await newPage();
    const podReady = waitForSessionPod(h.cluster, environment, details.name, log);
    const opened = openDashboard(page, h.portalUrl, details, h.cluster, log);
    podReady.catch(() => {});
    opened.catch(() => {});
    await Promise.race([opened, podReady.then(() => opened)]);
    const pod = await podReady;
    result.pod = pod;
    if (h.mirror) {
      result.mirror = await h.mirror.sessionEvidence(environment, pod);
      log("mirror", result.mirror);
      if (!result.mirror.fromMirror) result.problems.push(`mirror: the workshop container runs ${result.mirror.image}, not the mirror's ${h.mirror.image}`);
    }
    result.kubectl = await kubectlChecks(h.cluster, environment, pod);
    log("kubectl-checks", result.kubectl);
    say(`kubectl checks done, walking the instructions`);

    // After a page, the walk waits for the lines expected after it, then
    // sends the probes due after it.
    const expectedLines = expectedLineChecks({ expected: fixture.expectTerminalLines, log });
    result.walk = await walkInstructions(page, dir, log, {
      actionMarkup: h.cluster.platform.actionMarkup,
      ignore: fixture.ignoreTerminalLines,
      afterPage: async (slug, walk) => {
        await expectedLines.afterPage(slug, walk);
        await probes.afterPage(slug);
      },
    });
    say(`walked ${result.walk.pages} pages, ${result.walk.clicked} actions clicked`);
    if (!result.walk.completed) result.problems.push("the walk did not reach the last instruction page");
    for (const f of result.walk.failed) result.problems.push(`walk: ${f.page}${f.action !== undefined ? ` action ${f.action}` : ""}: ${f.error}`);
    for (const e of result.walk.terminalErrors) result.problems.push(`terminal error on ${e.page}: ${e.line}`);
    if (fixture.expectTerminalLines.length) {
      result.expectedTerminalLines = expectedLines.results(result.walk.terminalLines);
      log("expected-terminal-lines", { lines: result.expectedTerminalLines });
      result.problems.push(...expectedLineProblems(result.expectedTerminalLines));
    }
    if (fixture.expectActionResults.length) {
      result.expectedActionResults = matchActionResults(fixture.expectActionResults, result.walk.actions);
      log("expected-action-results", { results: result.expectedActionResults });
      result.problems.push(...actionResultProblems(result.expectedActionResults));
    }
    if (result.features.actionIcons) {
      say("checking the icons of the actions on the pages the fixture names");
      result.actionIcons = await checkActionIcons(page, fixture.actionIcons, log);
      result.problems.push(...actionIconProblems(result.actionIcons));
    }
    if (result.features.headerTitles) {
      say("checking the titles in the instructions' bar on the pages the fixture names");
      result.headerTitles = await checkHeaderTitles(page, fixture.headerTitles, log);
      result.problems.push(...headerTitleProblems(result.headerTitles));
    }

    if (result.features.probes) {
      say("sending the probes due at the end of the walk");
      await probes.afterWalk();
      reportProbes();
      const passed = result.probes.filter((p) => p.passed).length;
      say(`${passed} of ${result.probes.length} probes answered as expected`);
    }

    await terminalThemeStep({ platform: h.cluster.platform, page, result, log });

    // The walk leaves the page on the dashboard, served from the session's
    // environment, whose namespace holds its copy of the theme.
    result.theme.dashboard = await checkTheme(page, DASHBOARD_STYLESHEET, h.theme.marker);
    log("theme-dashboard", result.theme.dashboard);
    for (const [where, t] of Object.entries(result.theme)) {
      if (!t.served || !t.applied) result.problems.push(`theme: the ${where} ${themeOutcome(t)}`);
    }
    if (h.cluster.platform.themeTokens) result.problems.push(...themeTokenProblems((result.themeTokens = await checkThemeTokens(page, log))));
    await colorModesStep({ fixture, page, portal, environment, newPage, h, result, log, say });
    await actionsMenuStep({ fixture, page, result, log, say });
    await barTooltipsStep({ fixture, page, result, log, say });
    await portalColorModesStep({ fixture, page, newPage, h, result, log, say });

    if (result.features.websockets) {
      say("connecting websockets through the session's ingresses, with and without the login");
      result.websockets = await websocketChecks({ cluster: h.cluster, session: details.name, workshop: h.workshops[fixture.name], newPage, log });
      result.problems.push(...websocketProblems(result.websockets));
    }

    if (result.features.console) {
      say(`holding the console for ${Math.round(h.profile.holdMs / 1000)}s`);
      const hold = await holdConsole(page, dir, details.name, log, h.profile);
      result.console = summariseHold(hold);
      result.console.log = await consoleLog(h.cluster, environment, pod);
    }

    if (result.features.tunnel) {
      say("connecting over the SSH tunnel from this host");
      result.tunnel = await tunnelCheck(h.cluster, environment, details.name, dir);
      log("tunnel", result.tunnel);
      if (!result.tunnel.connected) result.problems.push(`tunnel: ${result.tunnel.output || "no connection"}`);
    }

    if (result.features.terminalCopyPaste) {
      say("pressing the terminal copy and paste shortcuts under each platform");
      // The walk's page lets go of the terminals the step connects to.
      await page.goto("about:blank").catch(() => {});
      result.terminalCopyPaste = await runCopyPaste({
        newPage,
        browserVersion: await context.browser().version(),
        cluster: h.cluster,
        environment,
        pod,
        sessionPageUrl: `${h.portalUrl}/workshops/session/${details.name}/`,
        sessionHost: h.cluster.hostname(details.name),
        log,
        screenshot: (p, name) => screenshot(p, dir, name, log),
      });
      result.problems.push(...copyPasteProblems(result.terminalCopyPaste));
    }

    const restarts = await h.cluster.kubectlJson(["-n", environment, "get", "pod", pod]);
    const workshopContainer = restarts.status?.containerStatuses?.find((c) => c.name === "workshop");
    result.workshopContainerRestarts = workshopContainer?.restartCount ?? null;
  } catch (e) {
    result.problems.push(`harness: ${String(e.message || e).slice(0, 800)}`);
    log("fatal", { error: String(e.stack || e).slice(0, 2000) });
  } finally {
    if (portal?.token && result.session) {
      const t = await portal.terminate(result.session).catch((e) => ({ status: -1, body: String(e) }));
      log("session-terminated", { status: t.status });
    }
    await context.close().catch(() => {});
    if (ownBrowser) {
      await ownBrowser.close().catch(() => {});
      fs.rmSync(ownProfile, { recursive: true, force: true });
    }
  }
  return finish();
}

// summariseHold reduces the console probes to whether the console answered
// throughout, what its namespace selector showed, and what it listed.
export function summariseHold(hold) {
  const probes = hold.probes;
  const answered = probes.filter((p) => p.pods?.status === 200).length;
  const last = probes[probes.length - 1] ?? {};
  const selectors = [...new Set(probes.map((p) => p.selector).filter(Boolean))];
  return {
    tab: hold.tab,
    probes: probes.length,
    answered,
    state: !hold.tab ? "no console tab" : answered === 0 ? "down" : answered === probes.length ? "up" : "intermittent",
    maxPodListMs: Math.max(0, ...probes.map((p) => p.pods?.ms ?? 0)),
    selector: selectors.join(", ") || null,
    namespaceList: last.namespaceList ?? null,
    settings: last.settings ?? null,
    maxNotifications: Math.max(0, ...probes.map((p) => p.notifications ?? 0)),
  };
}
