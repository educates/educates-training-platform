/*
Copyright 2026.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

package platform

import (
	"fmt"
	"maps"
	"math"
	"reflect"
	"regexp"
	"slices"
	"strings"
	"testing"

	corev1 "k8s.io/api/core/v1"
	"sigs.k8s.io/yaml"

	platformv1alpha1 "github.com/educates/educates-training-platform/installer/operator/api/platform/v1alpha1"
	vendoredcharts "github.com/educates/educates-training-platform/installer/operator/vendored-charts"
)

// Plain unit tests of the session-manager chart's default-website-theme
// Secret, which sessions mount at /opt/eduk8s/theme and the training
// portal serves its theme from. Every theme file must exist, empty when
// neither Educates nor the platform operator gives it content, so that the
// dashboard, instructions and portal pages that always link them don't get
// a 404. The style sheets of the dashboard, the instructions and the
// training portal carry Educates' defaults, which offer light, dark and
// system modes.

// renderWebsiteThemeData installs the session-manager chart with vals
// and returns the stringData of the default-website-theme Secret.
func renderWebsiteThemeData(t *testing.T, vals map[string]any) map[string]string {
	t.Helper()

	for doc := range renderManifests(t, vendoredcharts.SessionManager, vals) {
		var s corev1.Secret
		if err := yaml.Unmarshal([]byte(doc), &s); err != nil {
			t.Fatalf("parse rendered manifest: %v", err)
		}
		if s.Kind == "Secret" && s.Name == "default-website-theme" {
			return s.StringData
		}
	}
	t.Fatalf("no default-website-theme Secret in the rendered session-manager chart")
	return nil
}

// emptyWebsiteTheme returns every file of the default website theme,
// each empty.
func emptyWebsiteTheme() map[string]string {
	return map[string]string{
		"workshop-dashboard.html":    "",
		"workshop-dashboard.js":      "",
		"workshop-dashboard.css":     "",
		"workshop-instructions.html": "",
		"workshop-instructions.js":   "",
		"workshop-instructions.css":  "",
		"workshop-started.html":      "",
		"workshop-finished.html":     "",
		"training-portal.html":       "",
		"training-portal.js":         "",
		"training-portal.css":        "",
	}
}

func TestSessionManagerChart_DefaultWebsiteThemeOffersColorModes(t *testing.T) {
	values := renderSessionManagerValues(&platformv1alpha1.SessionManager{}, valuesTestClusterConfig(), "educates-installer", testImageRegistryNamespace)

	got := renderWebsiteThemeData(t, values)

	for _, file := range defaultStyleSheets {
		modes := cssDeclarations(got[file], ":root")["--educates-color-modes"]
		if modes != "light dark" {
			t.Errorf("%s declares --educates-color-modes %q on :root, want %q", file, modes, "light dark")
		}
	}
	if others, want := withoutDefaultStyleSheets(got), withoutDefaultStyleSheets(emptyWebsiteTheme()); !reflect.DeepEqual(others, want) {
		t.Errorf("default-website-theme stringData, besides the style sheets with Educates' defaults, = %v, want %v", others, want)
	}
}

func TestSessionManagerChart_DefaultWebsiteThemeColorsTerminalsInBothModes(t *testing.T) {
	values := renderSessionManagerValues(&platformv1alpha1.SessionManager{}, valuesTestClusterConfig(), "educates-installer", testImageRegistryNamespace)

	css := renderWebsiteThemeData(t, values)["workshop-dashboard.css"]

	light := cssDeclarations(css, ":root")
	dark := cssDeclarations(css, `[data-bs-theme="dark"]`)
	for mode, tokens := range map[string]map[string]string{"light": light, "dark": dark} {
		for _, token := range terminalColorTokens {
			if tokens[token] == "" {
				t.Errorf("workshop-dashboard.css sets no %s for %s mode", token, mode)
			}
		}
	}

	background, foreground := hexColor(t, light["--educates-terminal-background"]), hexColor(t, light["--educates-terminal-foreground"])
	if background.luminance() < 0.9 || contrast(background, foreground) < 7 {
		t.Errorf("light mode's terminal is %s text on %s, want dark text on white", light["--educates-terminal-foreground"], light["--educates-terminal-background"])
	}
	background, foreground = hexColor(t, dark["--educates-terminal-background"]), hexColor(t, dark["--educates-terminal-foreground"])
	if background.luminance() > 0.02 || background.b <= background.r || contrast(background, foreground) < 7 {
		t.Errorf("dark mode's terminal is %s text on %s, want light text on dark navy", dark["--educates-terminal-foreground"], dark["--educates-terminal-background"])
	}
}

func TestSessionManagerChart_DefaultWebsiteThemeTerminalColorsReadOnTheirBackground(t *testing.T) {
	values := renderSessionManagerValues(&platformv1alpha1.SessionManager{}, valuesTestClusterConfig(), "educates-installer", testImageRegistryNamespace)

	css := renderWebsiteThemeData(t, values)["workshop-dashboard.css"]

	// Dark mode's black stays dark, as programs draw it as text on the
	// other colours, such as ls does for a directory on green, and as a
	// background under the terminal's text, so it is checked on its own.
	for mode, selector := range map[string]string{"light": ":root", "dark": `[data-bs-theme="dark"]`} {
		tokens := cssDeclarations(css, selector)
		background := hexColor(t, tokens["--educates-terminal-background"])
		for _, token := range terminalPaletteTokens {
			if mode == "dark" && token == "--educates-terminal-black" {
				continue
			}
			if ratio := contrast(background, hexColor(t, tokens[token])); ratio < 4.5 {
				t.Errorf("%s mode's %s, %s, has a contrast of %.2f against the terminal's background %s, want at least 4.5", mode, token, tokens[token], ratio, tokens["--educates-terminal-background"])
			}
		}
	}
}

func TestSessionManagerChart_DefaultWebsiteThemeDarkTerminalBlackReadsAsTextAndUnderText(t *testing.T) {
	values := renderSessionManagerValues(&platformv1alpha1.SessionManager{}, valuesTestClusterConfig(), "educates-installer", testImageRegistryNamespace)

	dark := cssDeclarations(renderWebsiteThemeData(t, values)["workshop-dashboard.css"], `[data-bs-theme="dark"]`)
	black := hexColor(t, dark["--educates-terminal-black"])

	// Text in black reads at 3:1 on the terminal's background, and the
	// terminal's text at 4.5:1 on black.
	if ratio := contrast(hexColor(t, dark["--educates-terminal-background"]), black); ratio < 3 {
		t.Errorf("dark mode's black, %s, has a contrast of %.2f against the terminal's background %s, want at least 3", dark["--educates-terminal-black"], ratio, dark["--educates-terminal-background"])
	}
	if ratio := contrast(black, hexColor(t, dark["--educates-terminal-foreground"])); ratio < 4.5 {
		t.Errorf("dark mode's terminal text, %s, has a contrast of %.2f against black, %s, want at least 4.5", dark["--educates-terminal-foreground"], ratio, dark["--educates-terminal-black"])
	}
}

func TestSessionManagerChart_WebsiteThemeAddsInlineStylingAfterEducatesDefaults(t *testing.T) {
	values := renderSessionManagerValues(&platformv1alpha1.SessionManager{}, valuesTestClusterConfig(), "educates-installer", testImageRegistryNamespace)
	defaults := renderWebsiteThemeData(t, values)
	values["websiteStyling"] = map[string]any{
		"inline": map[string]any{
			"workshopDashboard":    map[string]any{"style": "body { color: red; }"},
			"workshopInstructions": map[string]any{"style": ":root { --educates-color-accent: #a0522d; }"},
			"workshopStarted":      map[string]any{"html": "<p>started</p>"},
			"trainingPortal":       map[string]any{"html": "<meta name=portal>", "script": "console.log(1)", "style": "body { margin: 0; }"},
		},
	}

	got := renderWebsiteThemeData(t, values)

	for file, inline := range map[string]string{
		"workshop-dashboard.css":    "body { color: red; }",
		"workshop-instructions.css": ":root { --educates-color-accent: #a0522d; }",
		"training-portal.css":       "body { margin: 0; }",
	} {
		css := got[file]
		if !strings.HasPrefix(css, defaults[file]) || !strings.HasSuffix(css, inline) || len(css) < len(defaults[file])+len(inline) {
			t.Errorf("%s = %q, want Educates' defaults %q followed by the inline style %q", file, css, defaults[file], inline)
		}
	}
	want := withoutDefaultStyleSheets(emptyWebsiteTheme())
	want["workshop-started.html"] = "<p>started</p>"
	want["training-portal.html"] = "<meta name=portal>"
	want["training-portal.js"] = "console.log(1)"
	if others := withoutDefaultStyleSheets(got); !reflect.DeepEqual(others, want) {
		t.Errorf("default-website-theme stringData, besides the style sheets with Educates' defaults, = %v, want %v", others, want)
	}
}

// cssDeclarations returns the declarations of the rules of css whose
// selector is selector, by property, a later rule's value winning over an
// earlier one's.
func cssDeclarations(css, selector string) map[string]string {
	declarations := map[string]string{}
	css = cssComment.ReplaceAllString(css, "")
	for rule := range strings.SplitSeq(css, "}") {
		head, body, found := strings.Cut(rule, "{")
		if !found || strings.TrimSpace(head) != selector {
			continue
		}
		for declaration := range strings.SplitSeq(body, ";") {
			property, value, found := strings.Cut(declaration, ":")
			if found {
				declarations[strings.TrimSpace(property)] = strings.TrimSpace(value)
			}
		}
	}
	return declarations
}

var cssComment = regexp.MustCompile(`(?s)/\*.*?\*/`)

// defaultStyleSheets are the theme files that carry Educates' defaults: the
// style sheets of the dashboard, the instructions and the training portal.
var defaultStyleSheets = []string{"workshop-dashboard.css", "workshop-instructions.css", "training-portal.css"}

// withoutDefaultStyleSheets returns a copy of the theme files without the
// style sheets that carry Educates' defaults.
func withoutDefaultStyleSheets(files map[string]string) map[string]string {
	others := maps.Clone(files)
	for _, file := range defaultStyleSheets {
		delete(others, file)
	}
	return others
}

// terminalSurfaceTokens are the custom properties that set the colours a
// terminal draws itself with: its background, text, cursor and selection.
var terminalSurfaceTokens = []string{
	"--educates-terminal-background",
	"--educates-terminal-foreground",
	"--educates-terminal-cursor",
	"--educates-terminal-cursor-accent",
	"--educates-terminal-selection-background",
}

// terminalPaletteTokens are the custom properties that set the sixteen
// colours a program in a terminal selects by number.
var terminalPaletteTokens = []string{
	"--educates-terminal-black",
	"--educates-terminal-red",
	"--educates-terminal-green",
	"--educates-terminal-yellow",
	"--educates-terminal-blue",
	"--educates-terminal-magenta",
	"--educates-terminal-cyan",
	"--educates-terminal-white",
	"--educates-terminal-bright-black",
	"--educates-terminal-bright-red",
	"--educates-terminal-bright-green",
	"--educates-terminal-bright-yellow",
	"--educates-terminal-bright-blue",
	"--educates-terminal-bright-magenta",
	"--educates-terminal-bright-cyan",
	"--educates-terminal-bright-white",
}

// terminalColorTokens are the custom properties that set the terminals'
// colours.
var terminalColorTokens = slices.Concat(terminalSurfaceTokens, terminalPaletteTokens)

// rgb is a colour's red, green and blue, each from 0 to 255.
type rgb struct{ r, g, b uint8 }

// hexColor parses a colour written as #rrggbb.
func hexColor(t *testing.T, value string) rgb {
	t.Helper()
	var c rgb
	if _, err := fmt.Sscanf(value, "#%02x%02x%02x", &c.r, &c.g, &c.b); err != nil || len(value) != 7 {
		t.Fatalf("colour %q is not written as #rrggbb", value)
	}
	return c
}

// luminance is the colour's relative luminance, from 0 for black to 1 for
// white, as WCAG 2 defines it.
func (c rgb) luminance() float64 {
	linear := func(v uint8) float64 {
		s := float64(v) / 255
		if s <= 0.04045 {
			return s / 12.92
		}
		return math.Pow((s+0.055)/1.055, 2.4)
	}
	return 0.2126*linear(c.r) + 0.7152*linear(c.g) + 0.0722*linear(c.b)
}

// contrast is the WCAG 2 contrast ratio of two colours, from 1 to 21.
func contrast(a, b rgb) float64 {
	la, lb := a.luminance(), b.luminance()
	return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)
}
