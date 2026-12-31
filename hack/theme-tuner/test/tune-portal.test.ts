import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmod, cp, readFile, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { checkout, commandLine, temporaryCheckout, temporaryDirectory } from "./command-line.ts";
import { openTuner, type Tuner } from "./tuner.ts";

// uv gets the packages the first time, so only then do these tests need a
// network other than the loopback address.
const uvIsThere = await new Promise<boolean>((resolve) => execFile("uv", ["--version"], (error) => resolve(!error)));
const needsUv = { skip: uvIsThere ? false : "uv, which renders the training portal's pages, is missing here" };

const modes = ["light", "dark"];

const openPortal = (t: TestContext, ...args: string[]) => openTuner(t, "--preview", "portal", ...args);

// The portal's preview, as the tuner's page is told of it.
async function listed(tuner: Tuner) {
  const { previews } = JSON.parse((await tuner.ask("/api/previews")).text);
  return previews.find(({ name }: { name: string }) => name === "portal");
}

const templates = {
  login: "training-portal/src/project/templates/registration/login.html",
  catalogue: "training-portal/src/project/apps/workshops/templates/workshops/catalog.html",
  finished: "training-portal/src/project/apps/workshops/templates/workshops/finished.html",
};

// Opens the portal's preview on a checkout of its own, whose files `edit`
// changes, given their path in it.
async function openEditablePortal(t: TestContext) {
  const own = await temporaryCheckout(t, {});
  const packages = "workshop-images/base-environment/opt/gateway/node_modules";
  await symlink(join(checkout, packages), join(own, packages));
  for (const path of ["src/project", "uv.lock", ".python-version"]) {
    await cp(join(checkout, "training-portal", path), join(own, "training-portal", path), { recursive: true });
  }
  const tuner = await openPortal(t, "--checkout", own, await temporaryDirectory(t, {}));
  const edit = async (path: string, change: (text: string) => string) => {
    const text = await readFile(join(own, path), "utf8");
    assert.notEqual(change(text), text, `nothing to change in ${path}`);
    await writeFile(join(own, path), change(text));
  };
  return { tuner, edit };
}

// What each page of the portal says, by the label of its view.
const pages: Record<string, RegExp> = {
  "Portal catalogue": /class="btn btn-primary[^"]*">Start workshop</,
  "Portal login": /<h1>Login to your account<\/h1>/,
  "Portal registration": /<h1>Create an account<\/h1>/,
  "Portal finished page": /<h1>Workshop session finished<\/h1>/,
  "Session cover": /<div id="startup-cover-panel">/,
};

test("the portal's pages are served in each mode, from its own templates", needsUv, async (t) => {
  const tuner = await openPortal(t, await temporaryDirectory(t, {}));
  const { page, views } = await listed(tuner);
  assert.equal(page, "portal");
  assert.deepEqual(views.map(({ label }: { label: string }) => label), Object.keys(pages));
  for (const { label, path } of views) {
    for (const mode of modes) {
      const answer = await tuner.ask(`/preview/${mode}/portal/${path}`);
      assert.equal(answer.status, 200, answer.text);
      assert.match(answer.headers["content-type"]!, /^text\/html/);
      assert.match(answer.text, pages[label]);
      assert.match(answer.text, new RegExp(`<html[^>]* data-bs-theme="${mode}"`));
      // With this script, a click selects a component of the portal.
      assert.match(answer.text, /<script src="\/tuner\/frame\.js"[^>]* data-page="portal"/);
    }
  }
  assert.equal((await tuner.ask("/preview/light/portal/elsewhere/")).status, 404);
});

test("the Theme's HTML is rendered into the pages whose view gives it, as it is now", needsUv, async (t) => {
  const before = `<meta name="theme" content="before & {{ after }}">\n`;
  const directory = await temporaryDirectory(t, { "training-portal.html": before });
  const tuner = await openPortal(t, directory);
  for (const mode of modes) {
    for (const path of ["catalogue/", "session/"]) {
      const { text } = await tuner.ask(`/preview/${mode}/portal/${path}`);
      assert.ok(text.slice(0, text.indexOf("</head>")).includes(before), text);
    }
    // The views of these pages leave it out.
    for (const path of ["login/", "registration/", "finished/"]) {
      assert.ok(!(await tuner.ask(`/preview/${mode}/portal/${path}`)).text.includes(`name="theme"`), path);
    }
  }
  await writeFile(join(directory, "training-portal.html"), `<meta name="theme" content="after">\n`);
  assert.match((await tuner.ask("/preview/dark/portal/catalogue/")).text, /<meta name="theme" content="after">/);
});

test("the pages are rendered together, and again once what they are made from changes", needsUv, async (t) => {
  // A uv which notes each command it is given.
  const commands = await temporaryDirectory(t, { log: "" });
  const { PATH } = process.env;
  t.after(() => (process.env.PATH = PATH));
  const script = `#!/bin/sh\necho "$1" >> "${commands}/log"\nPATH="${PATH}" exec uv "$@"\n`;
  await writeFile(join(commands, "uv"), script);
  await chmod(join(commands, "uv"), 0o755);
  process.env.PATH = `${commands}:${PATH}`;
  const renders = async () => (await readFile(join(commands, "log"), "utf8")).match(/^run$/gm)?.length ?? 0;

  const directory = await temporaryDirectory(t, {});
  const tuner = await openPortal(t, directory);
  const { views } = await listed(tuner);
  const paths = modes.flatMap((mode) => views.map(({ path }: { path: string }) => `/preview/${mode}/portal/${path}`));
  for (const _ of ["first", "again"]) {
    const answers = await Promise.all(paths.map((path) => tuner.ask(path)));
    for (const { status, text } of answers) assert.equal(status, 200, text);
    assert.equal(await renders(), 1);
  }
  await writeFile(join(directory, "training-portal.html"), "<!-- changed -->");
  await Promise.all(paths.map((path) => tuner.ask(path)));
  assert.equal(await renders(), 2);
});

// The colours of the lights on the cards of a catalogue, in their order.
const lights = (catalogue: string) =>
  [...catalogue.matchAll(/class="float-end (\w+)-light"/g)].map(([, color]) => color);

test("the catalogue has a workshop with a session, one with room and one that is full", needsUv, async (t) => {
  const tuner = await openPortal(t, await temporaryDirectory(t, {}));
  const { text } = await tuner.ask("/preview/light/portal/catalogue/");
  assert.deepEqual(lights(text), ["green", "orange", "red"]);
  assert.doesNotMatch(text, /id="notification"/);
});

// What each of the portal's notices says, by its label, in the order of the
// template of its page.
const notices: Record<string, Record<string, RegExp>> = {
  "catalogue/": {
    "Session deleted notice": /class="alert alert-success[^]*Your session was deleted\./,
    "Session unavailable notice": /class="alert alert-warning[^]*No session available\./,
    "Session invalid notice": /class="alert alert-danger[^]*Session invalid or expired\./,
    "Workshop invalid notice": /class="alert alert-danger[^]*Invalid workshop\./,
    "Startup timeout notice": /class="alert alert-danger[^]*Startup timeout\./,
  },
  "finished/": {
    "Session unavailable notice": /<h1>Workshop session unavailable<\/h1>/,
    "Workshop invalid notice": /<h1>Workshop not available<\/h1>/,
    "Session expired notice": /<h1>Workshop session expired<\/h1>/,
  },
};

test("each of the portal's notices can be shown on its page, one at a time", needsUv, async (t) => {
  const tuner = await openPortal(t, await temporaryDirectory(t, {}));
  const { parts } = await listed(tuner);
  for (const [view, expected] of Object.entries(notices)) {
    const own = parts.filter((part: { view: string }) => part.view === view);
    assert.deepEqual(own.map(({ label }: { label: string }) => label), Object.keys(expected));
    assert.equal(new Set(own.map(({ group }: { group: string }) => group)).size, 1);
    for (const { id, label } of own) {
      // The page with a notice is at the id of its part.
      const answer = await tuner.ask(`/preview/light/portal/${id}`);
      assert.equal(answer.status, 200, answer.text);
      assert.match(answer.text, expected[label], id);
    }
  }
  // The portal takes a workshop whose session was just deleted for one without.
  const { text } = await tuner.ask("/preview/light/portal/catalogue/session-deleted/");
  assert.deepEqual(lights(text), ["orange", "orange", "red"]);
});

test("a notice added to the portal can be shown with no change to the tuner", needsUv, async (t) => {
  const { tuner, edit } = await openEditablePortal(t);
  const added = `{% if notification == "portal-closing" %}<p>The portal is closing.</p>{% endif %}`;
  await edit(templates.catalogue, (text) => text.replace("{% block content %}", `{% block content %}${added}`));
  const { parts } = await listed(tuner);
  assert.equal(parts[0].label, "Portal closing notice");
  assert.match((await tuner.ask(`/preview/dark/portal/${parts[0].id}`)).text, /The portal is closing\./);
});

test("each file the pages load is served here, and none is asked of another host", needsUv, async (t) => {
  // What a portal which reports to analytics services has in its environment.
  const tracking = ["GOOGLE_TRACKING_ID", "CLARITY_TRACKING_ID", "AMPLITUDE_TRACKING_ID"];
  for (const name of tracking) process.env[name] = "tracked";
  t.after(() => tracking.forEach((name) => delete process.env[name]));
  const theme = { "training-portal.css": "", "training-portal.js": "" };
  const tuner = await openPortal(t, await temporaryDirectory(t, theme));
  const types: Record<string, RegExp> = {
    css: /^text\/css/,
    js: /^text\/javascript/,
    ico: /^image\/x-icon/,
    png: /^image\/png/,
  };
  for (const { path } of (await listed(tuner)).views) {
    const { text } = await tuner.ask(`/preview/light/portal/${path}`);
    assert.doesNotMatch(text, /tracked/, path);
    const addresses = [...text.matchAll(/<(?:link|script|img)[^>]* (?:href|src)="([^"]+)"/g)].map((match) => match[1]);
    assert.ok(addresses.length >= 9, addresses.join(" "));
    for (const address of addresses) {
      assert.match(address, /^\/(?!\/)/);
      const answer = await tuner.ask(address);
      assert.equal(answer.status, 200, address);
      assert.match(answer.headers["content-type"]!, types[address.split(".").at(-1)!], address);
    }
  }
});

test("a page has the portal's own policy on what it may load", needsUv, async (t) => {
  const tuner = await openPortal(t, await temporaryDirectory(t, {}));
  const { text } = await tuner.ask("/preview/light/portal/session/");
  const [, policy] = /<head>.*?<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(text) ?? [];
  assert.ok(policy, text);
  for (const directive of ["default-src 'none'", "style-src 'self'", "font-src 'self'"]) {
    assert.ok(policy.split("; ").includes(directive), policy);
  }
  // A web browser takes no word on these from a page.
  assert.doesNotMatch(policy, /frame-ancestors/);
  // The page's own inline script is let through.
  const [, nonce] = /<script nonce="([^"]+)">\s*setup_readiness_check\(/.exec(text) ?? [];
  assert.match(policy, new RegExp(`script-src [^;]*'nonce-${nonce}'`));
});

test("no field takes the focus, which would scroll the tuner's page to it", needsUv, async (t) => {
  const tuner = await openPortal(t, await temporaryDirectory(t, {}));
  for (const path of ["login/", "registration/"]) {
    const { text } = await tuner.ask(`/preview/light/portal/${path}`);
    assert.match(text, /<input[^>]* name="username"[^>]*>/);
    assert.doesNotMatch(text, /autofocus/);
  }
});

test("a page of a visitor who is logged in is given who it is", needsUv, async (t) => {
  const { tuner, edit } = await openEditablePortal(t);
  const greeting = (text: string) => text.replace("<body", "<body data-visitor=\"{{ user.username }}\"");
  await edit("training-portal/src/project/templates/project-base.html", greeting);
  await edit("training-portal/src/project/apps/workshops/templates/workshops/session.html", greeting);
  const visitor = async (path: string) =>
    / data-visitor="([^"]*)"/.exec((await tuner.ask(`/preview/light/portal/${path}`)).text)?.[1];
  for (const path of ["catalogue/", "session/"]) assert.equal(await visitor(path), "visitor", path);
  for (const path of ["login/", "registration/", "finished/"]) assert.equal(await visitor(path), "", path);
});

test("the session cover waits for no session", needsUv, async (t) => {
  const tuner = await openPortal(t, await temporaryDirectory(t, {}));
  const { text } = await tuner.ask("/static/workshops/scripts/session.js");
  assert.match(text, /setup_readiness_check/);
  // The portal's own asks the session whether it is ready, and leaves the page
  // when it takes too long.
  assert.doesNotMatch(text, /\/session\/poll|location/);
});

test("the packages are at the versions the portal's lock file pins, which is read each time", needsUv, async (t) => {
  const { tuner, edit } = await openEditablePortal(t);
  assert.equal((await tuner.ask("/preview/light/portal/login/")).status, 200);
  for (const name of ["django", "django-registration", "django-crispy-forms", "crispy-bootstrap5", "asgiref"]) {
    const pinned = new RegExp(`(name = "${name}"\\nversion = )"([^"]+)"`);
    let version = "";
    // No package has this version, so uv says it can't get it.
    await edit("training-portal/uv.lock", (text) => {
      version = pinned.exec(text)![2];
      return text.replace(pinned, `$1"0.0.0"`);
    });
    const answer = await tuner.ask("/preview/light/portal/login/");
    assert.equal(answer.status, 500);
    assert.ok(answer.text.includes(`${name}==0.0.0`), answer.text);
    assert.doesNotMatch(answer.text, /^ +at /m);
    await edit("training-portal/uv.lock", (text) => text.replace(pinned, `$1"${version}"`));
    assert.equal((await tuner.ask("/preview/light/portal/login/")).status, 200);
  }
});

test("uv is named when it is missing, with how to get it, and nothing starts", async (t) => {
  const directory = await temporaryDirectory(t, {});
  const env = { ...process.env, PATH: await temporaryDirectory(t, {}) };
  const args = [commandLine, "tune", "--preview", "portal", "--port", "0", directory];
  const run = await new Promise<{ code: unknown; stdout: string; stderr: string }>((resolve) => {
    execFile(process.execPath, args, { env }, (error, stdout, stderr) =>
      resolve({ code: error?.code, stdout, stderr }),
    );
  });
  assert.equal(run.code, 1);
  assert.equal(run.stdout, "");
  assert.match(run.stderr, /^ {2}uv: to get it, .*docs\.astral\.sh\/uv/m);
});

// A template which came to use something the tuner doesn't give it, with the
// line it does so on, and what the tuner is to name.
const lacks: Record<string, [keyof typeof templates, (text: string) => string, RegExp]> = {
  "a value it shows": [
    "login",
    (text) => text.replace("<h1>", "\n<h1>{{ support_address }} "),
    /registration\/login\.html:\d+: .*support_address/,
  ],
  "a value it only tests": [
    "login",
    (text) => text.replace("<h1>", "{% if support_address %}Ask for help{% endif %}<h1>"),
    /registration\/login\.html:\d+: .*support_address/,
  ],
  "a value it only compares": [
    "finished",
    (text) => text.replace("<p>You may", `{% if survey == "open" %}<p>Tell us more.</p>{% endif %}<p>You may`),
    /workshops\/finished\.html:\d+: .*survey/,
  ],
  "a value it gives a filter": [
    "finished",
    (text) => text.replace("<p>You may", "{{ notification|default:survey }}<p>You may"),
    /workshops\/finished\.html:\d+: .*survey/,
  ],
  "an attribute of a value": [
    "login",
    (text) => text.replace("<h1>", "<h1>{{ form.legend.title }} "),
    /registration\/login\.html:\d+: .*form\.legend\.title/,
  ],
  "an address": [
    "login",
    (text) => text.replace("<h1>", `<a href="{% url 'workshops_history' %}">History</a><h1>`),
    /registration\/login\.html:\d+: .*workshops_history/,
  ],
  "an address it keeps in a variable": [
    "login",
    (text) => text.replace("<h1>", "{% url 'workshops_history' as history %}{% if history %}History{% endif %}<h1>"),
    /registration\/login\.html:\d+: .*workshops_history/,
  ],
  "a library of tags": [
    "login",
    (text) => text.replace("{% load crispy_forms_tags %}", "{% load crispy_forms_tags markdown %}"),
    /registration\/login\.html:\d+: .*markdown/,
  ],
};

for (const [what, [template, change, names]] of Object.entries(lacks)) {
  test(`a template which uses ${what} the tuner doesn't give is named, in place of its page`, needsUv, async (t) => {
    const { tuner, edit } = await openEditablePortal(t);
    const [broken, whole] = template === "login" ? ["login/", "finished/"] : ["finished/", "login/"];
    assert.equal((await tuner.ask(`/preview/light/portal/${broken}`)).status, 200);
    await edit(templates[template], change);
    for (const mode of modes) {
      const answer = await tuner.ask(`/preview/${mode}/portal/${broken}`);
      assert.equal(answer.status, 500, answer.text);
      assert.match(answer.headers["content-type"]!, /^text\/plain/);
      assert.match(answer.text, names);
      assert.ok(answer.text.includes(templates[template]), answer.text);
      assert.equal((await tuner.ask(`/preview/${mode}/portal/${whole}`)).status, 200);
    }
  });
}
