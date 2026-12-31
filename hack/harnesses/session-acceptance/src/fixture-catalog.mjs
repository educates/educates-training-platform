// The fixtures under fixtures/: reading and checking each fixture.json, and
// which fixtures an install of a given version can run.

import fs from "node:fs";
import path from "node:path";
import { readActionIconChecks } from "./action-icons.mjs";
import { readExpectedActionResults } from "./actions.mjs";
import { readColorModeCheck } from "./color-modes.mjs";
import { readHeaderTitleChecks } from "./header-titles.mjs";
import { versionAtLeast } from "./install.mjs";
import { readProbeDefinitions } from "./probes.mjs";
import { readExpectedLines } from "./terminal.mjs";
import { isPlainObject, readRegularExpression } from "./validation.mjs";

// loadFixtures reads every fixture under fixturesDir, refusing, with an
// error naming the fixture, a fixture.json it can't read or whose keys are
// malformed.
export function loadFixtures(fixturesDir) {
  return fs
    .readdirSync(fixturesDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => {
      try {
        return readFixture(e.name, path.join(fixturesDir, e.name));
      } catch (error) {
        throw new Error(`fixture ${e.name}: ${error.message}`);
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function readFixture(name, dir) {
  let text;
  try {
    text = fs.readFileSync(path.join(dir, "fixture.json"), "utf8");
  } catch (e) {
    throw new Error(`can't read fixture.json: ${e.message}`);
  }
  let meta;
  try {
    meta = JSON.parse(text);
  } catch (e) {
    throw new Error(`fixture.json is not valid JSON: ${e.message}`);
  }
  if (!isPlainObject(meta)) throw new Error("fixture.json must hold an object");
  return {
    name,
    dir,
    sample: meta.sample ?? null,
    summary: meta.summary ?? "",
    // Terminal lines the workshop prints as expected output, which the
    // walk would otherwise report as errors.
    ignoreTerminalLines: regularExpressions(meta.ignoreTerminalLines, "ignoreTerminalLines"),
    // Terminal lines the walk has to show, each matching at least one, or
    // one shown after a named page, which the walk waits for.
    expectTerminalLines: readExpectedLines(meta.expectTerminalLines),
    // HTTP probes sent after a named instruction page or the walk.
    probes: readProbeDefinitions(meta.probes),
    // The result each named action has to show when the walk leaves its
    // page.
    expectActionResults: readExpectedActionResults(meta.expectActionResults),
    // The pages whose actions' copy and run icons are checked after the
    // walk, and what each check expects.
    actionIcons: readActionIconChecks(meta.actionIcons),
    // The pages whose titles in the bar of the instructions are checked
    // after the walk, and the titles each shows.
    headerTitles: readHeaderTitleChecks(meta.headerTitles),
    // The page whose elements are read in dark mode, once the walk is done,
    // when the dashboard's colour modes are checked.
    colorModes: readColorModeCheck(meta.colorModes),
    // Whether the menu of actions in the dashboard's bar is opened and
    // closed each way, once the walk is done.
    actionsMenu: meta.actionsMenu === true,
    // Whether the tooltips of the dashboard's bar are checked under the
    // pointer and on keyboard focus, once the walk is done.
    barTooltips: meta.barTooltips === true,
    // The platform version the fixture needs, such as "4.0".
    since: platformVersion(meta.since),
    // Directories of the fixture's workshop files holding the source of an
    // extension package, each published before the fixture is deployed.
    packages: packageDirectories(meta.packages),
    // Whether the session's terminal copy and paste shortcuts are
    // pressed under each platform.
    terminalCopyPaste: meta.terminalCopyPaste === true,
    // Whether websockets are checked through the session's ingresses,
    // with and without the session's login.
    websockets: meta.websockets === true,
    // The fixture's own workshop files, copied over the sample's.
    files: fs.existsSync(path.join(dir, "files")) ? path.join(dir, "files") : null,
    // Workshop definitions naming further images of the fixture's workshop
    // files, published after its own image.
    publish: furtherDefinitions(path.join(dir, "publish")),
  };
}

function furtherDefinitions(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".yaml"))
    .sort()
    .map((f) => path.join(dir, f));
}

function regularExpressions(value, key) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error(`${key} must be a list of regular expressions`);
  return value.map((r, i) => readRegularExpression(r, `${key}[${i}]`));
}

// platformVersion checks the since key of a fixture.json, a release of the
// platform, as "4.0" or "4.0.1": a version read from an install may carry a
// v or a pre-release, but the version a fixture needs never does.
function platformVersion(value) {
  if (value === undefined) return null;
  if (typeof value !== "string" || !/^\d+\.\d+(\.\d+)?$/.test(value)) {
    throw new Error(`since must be a platform version such as "4.0", not ${JSON.stringify(value)}`);
  }
  return value;
}

function packageDirectories(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error("packages must be a list of directories of the workshop files");
  return value.map((p, i) => {
    const inside = typeof p === "string" && p !== "" && !path.isAbsolute(p) && !path.normalize(p).startsWith("..");
    if (!inside) throw new Error(`packages[${i}] must be a directory of the workshop files, not ${JSON.stringify(p)}`);
    return p;
  });
}

// applicableFixtures splits fixtures into those the install of version
// installVersion can run and those it can't, as a fixture whose since names
// a later version, each with the reason it is not applicable.
export function applicableFixtures(fixtures, installVersion) {
  const applicable = [];
  const notApplicable = [];
  for (const f of fixtures) {
    if (!f.since || versionAtLeast(installVersion, f.since)) {
      applicable.push(f);
    } else {
      notApplicable.push({ fixture: f.name, summary: f.summary, since: f.since, reason: `needs ${f.since}, and the install runs ${installVersion}` });
    }
  }
  return { applicable, notApplicable };
}
