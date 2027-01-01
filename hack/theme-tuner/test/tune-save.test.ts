import assert from "node:assert/strict";
import { test } from "node:test";
import { save, type Files } from "./saving.ts";

const dashboard = "workshop-dashboard.css";
const instructions = "workshop-instructions.css";
const portal = "training-portal.css";

// A Theme with light and dark modes, whose three stylesheets hold `light` and
// `dark` beside the modes.
function theme(light = "", dark = ""): Files {
  const text = `/* A theme. */

:root {
  --educates-color-modes: light dark;
${light}}

[data-bs-theme="dark"] {
${dark}}

.card { border-width: 2px; } /* Cards. */
`;
  return { [dashboard]: text, [instructions]: text, [portal]: text };
}

test("a changed value is shown as a diff, and written to the stylesheets once it is confirmed", async (t) => {
  const files = theme("  --educates-color-header: #a0522d;\n", "  --educates-color-header: #5b2e19;\n");
  const { diff, after } = await save(t, files, { tokens: { "--educates-color-header": { light: "#2f4f4f" } } });
  assert.deepEqual(diff.files.map(({ file }) => file), [dashboard, instructions, portal]);
  assert.equal(
    diff.files[0].diff,
    `--- a/${dashboard}
+++ b/${dashboard}
@@ -2,7 +2,7 @@
 
 :root {
   --educates-color-modes: light dark;
-  --educates-color-header: #a0522d;
+  --educates-color-header: #2f4f4f;
 }
 
 [data-bs-theme="dark"] {
`,
  );
  for (const file of Object.keys(files)) {
    assert.equal(after[file], files[file].replace("#a0522d", "#2f4f4f"));
  }
});
