import assert from "node:assert/strict";
import { test } from "node:test";
import { headerTitleLines, headerTitleProblems, readHeaderTitleChecks } from "./header-titles.mjs";

test("a fixture checks the titles in the instructions' bar only on the pages it names", () => {
  assert.deepEqual(readHeaderTitleChecks(undefined), []);
});

test("the titles a page's bar shows are read by its slug", () => {
  const checks = readHeaderTitleChecks({
    "03-long-page": { workshop: "Dashboard Styling Test", page: "Reading a Long Page" },
  });
  assert.deepEqual(checks, [{ page: "03-long-page", expected: { workshop: "Dashboard Styling Test", page: "Reading a Long Page" } }]);
});

test("titles that are not a mapping of pages to the workshop's and page's titles are refused, naming where", () => {
  assert.throws(() => readHeaderTitleChecks(["03-long-page"]), /headerTitles must map page slugs/);
  assert.throws(() => readHeaderTitleChecks({ "03-long-page": "Reading a Long Page" }), /headerTitles\["03-long-page"\] must map workshop and page/);
  assert.throws(() => readHeaderTitleChecks({ "03-long-page": { page: "Reading a Long Page" } }), /headerTitles\["03-long-page"\]\.workshop must be the workshop's title/);
  assert.throws(() => readHeaderTitleChecks({ "03-long-page": { workshop: "Dashboard Styling Test", page: "" } }), /headerTitles\["03-long-page"\]\.page must be the page's title/);
  assert.throws(
    () => readHeaderTitleChecks({ "03-long-page": { workshop: "Dashboard Styling Test", page: "Reading a Long Page", lab: "x" } }),
    /headerTitles\["03-long-page"\] has no key lab, only workshop, page/,
  );
});

// What the check observes of a page whose bar shows its titles as it should.
function asExpected() {
  return {
    page: "03-long-page",
    expected: { workshop: "Dashboard Styling Test", page: "Reading a Long Page" },
    observed: {
      workshop: { text: "Dashboard Styling Test", shown: true, rightOfHome: true, colour: "rgb(255, 255, 255)", headerColour: "rgb(255, 255, 255)" },
      headingLines: 2,
      headingInView: { shown: false },
      headingPartlyInView: { shown: false },
      headingOutOfSight: { shown: true, text: "Reading a Long Page", tocName: "Reading a Long Page" },
      headingBackInView: { shown: false },
      tooltip: "Dashboard Styling Test \u203a Reading a Long Page",
    },
  };
}

test("a bar that shows the workshop's title, and the page's only once the heading is out of sight, passes", () => {
  assert.deepEqual(headerTitleProblems([asExpected()]), []);
});

test("a workshop's title missing, other than expected, away from the home button or not in the header's text colour is a problem for each", () => {
  const page = asExpected();
  page.observed.workshop = { text: "Workshop", shown: false, rightOfHome: false, colour: "rgb(204, 204, 204)", headerColour: "rgb(255, 255, 255)" };
  assert.deepEqual(headerTitleProblems([page]), [
    "bar titles: the workshop's title on 03-long-page does not show",
    `bar titles: the workshop's title on 03-long-page is "Workshop", not "Dashboard Styling Test"`,
    "bar titles: the workshop's title on 03-long-page is not right of the home button",
    "bar titles: the workshop's title on 03-long-page is rgb(204, 204, 204), not the header's text colour, rgb(255, 255, 255), which the home icon has",
  ]);
});

test("a page's title showing while any of the heading is in view, or not once it is out of sight, is a problem for each", () => {
  const page = asExpected();
  Object.assign(page.observed, {
    headingInView: { shown: true },
    headingPartlyInView: { shown: true },
    headingOutOfSight: { shown: false, text: "Reading a Long Page", tocName: "Reading a Long Page" },
    headingBackInView: { shown: true },
  });
  assert.deepEqual(headerTitleProblems([page]), [
    "bar titles: the page's title on 03-long-page showed while the heading was in view",
    "bar titles: the page's title on 03-long-page showed while the last of the heading was in view",
    "bar titles: the page's title on 03-long-page did not show once the heading was out of sight",
    "bar titles: the page's title on 03-long-page still showed once the last of the heading was back in view",
  ]);
});

test("a page's title other than expected, or than the table of contents' name for the page, is a problem", () => {
  const page = asExpected();
  page.observed.headingOutOfSight = { shown: true, text: "Long Page", tocName: "Reading a Long Page, Again" };
  assert.deepEqual(headerTitleProblems([page]), [
    `bar titles: the page's title on 03-long-page is "Long Page", not "Reading a Long Page"`,
    `bar titles: the page's title on 03-long-page is "Long Page", not the table of contents' name for the page, "Reading a Long Page, Again"`,
  ]);
});

test("a tooltip that does not give both titles in full is a problem", () => {
  const page = asExpected();
  page.observed.tooltip = "Dashboard Styling Test \u203a Reading a Long\u2026";
  assert.deepEqual(headerTitleProblems([page]), [
    `bar titles: the tooltip of the titles on 03-long-page, "Dashboard Styling Test \u203a Reading a Long\u2026", does not give both titles in full`,
  ]);
  page.observed.tooltip = null;
  assert.deepEqual(headerTitleProblems([page]), ["bar titles: the titles on 03-long-page showed no tooltip"]);
});

test("a page the check could not observe is a problem saying why", () => {
  assert.deepEqual(headerTitleProblems([{ page: "03-long-page", expected: asExpected().expected, error: "the instructions did not load 03-long-page" }]), [
    "bar titles: 03-long-page was not checked: the instructions did not load 03-long-page",
  ]);
});

test("the report says, for each page, which titles the bar showed and when", () => {
  const failing = asExpected();
  failing.page = "04-short-page";
  failing.observed.headingLines = 1;
  failing.observed.headingPartlyInView = { shown: true };
  assert.deepEqual(headerTitleLines([asExpected(), failing, { page: "05-missing", expected: failing.expected, error: "no such page" }]), [
    `- Bar titles on 03-long-page: the workshop's title "Dashboard Styling Test", the page's title "Reading a Long Page" once the heading, of 2 lines, was out of sight, hidden while any of it showed, tooltip "Dashboard Styling Test \u203a Reading a Long Page", as expected`,
    `- Bar titles on 04-short-page: the workshop's title "Dashboard Styling Test", the page's title "Reading a Long Page" once the heading, of 1 line, was out of sight, shown while any of it showed, tooltip "Dashboard Styling Test \u203a Reading a Long Page", NOT as expected`,
    "- Bar titles on 05-missing: not checked: no such page",
  ]);
});
