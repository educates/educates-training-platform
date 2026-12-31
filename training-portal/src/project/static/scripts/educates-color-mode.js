// Built from the workshop gateway's colour mode sources. Do not edit it by hand: refresh it with 'make update-training-portal-color-mode'.
"use strict";
(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // build/frontend/scripts/bar-tooltips.js
  var require_bar_tooltips = __commonJS({
    "build/frontend/scripts/bar-tooltips.js"(exports) {
      "use strict";
      Object.defineProperty(exports, "__esModule", { value: true });
      exports.hide_tooltip_while_menu_open = exports.show_tooltip_on_keyboard_focus = exports.BAR_TOOLTIP_OPTIONS = void 0;
      exports.BAR_TOOLTIP_OPTIONS = {
        trigger: "hover",
        placement: "bottom",
        fallbackPlacements: ["bottom"],
        delay: { show: 500, hide: 0 }
      };
      function show_tooltip_on_keyboard_focus(button, tooltip) {
        button === null || button === void 0 ? void 0 : button.addEventListener("focus", () => {
          var _a;
          if (button.matches(":focus-visible"))
            (_a = tooltip()) === null || _a === void 0 ? void 0 : _a.show();
        });
        button === null || button === void 0 ? void 0 : button.addEventListener("blur", () => {
          var _a;
          return (_a = tooltip()) === null || _a === void 0 ? void 0 : _a.hide();
        });
        button === null || button === void 0 ? void 0 : button.addEventListener("keydown", (event) => {
          var _a;
          if (event.key == "Escape")
            (_a = tooltip()) === null || _a === void 0 ? void 0 : _a.hide();
        });
      }
      exports.show_tooltip_on_keyboard_focus = show_tooltip_on_keyboard_focus;
      function hide_tooltip_while_menu_open(button, tooltip) {
        button === null || button === void 0 ? void 0 : button.addEventListener("show.bs.dropdown", () => {
          var _a, _b;
          (_a = tooltip()) === null || _a === void 0 ? void 0 : _a.hide();
          (_b = tooltip()) === null || _b === void 0 ? void 0 : _b.disable();
        });
        button === null || button === void 0 ? void 0 : button.addEventListener("hidden.bs.dropdown", () => {
          var _a;
          return (_a = tooltip()) === null || _a === void 0 ? void 0 : _a.enable();
        });
      }
      exports.hide_tooltip_while_menu_open = hide_tooltip_while_menu_open;
    }
  });

  // build/frontend/scripts/color-mode.js
  var require_color_mode = __commonJS({
    "build/frontend/scripts/color-mode.js"(exports) {
      "use strict";
      Object.defineProperty(exports, "__esModule", { value: true });
      exports.color_mode_cookie = exports.color_mode_from_cookies = exports.COLOR_MODE_COOKIE = exports.resolve_color_mode = exports.color_mode_choice = exports.COLOR_MODE_ICONS = void 0;
      exports.COLOR_MODE_ICONS = {
        light: "fa-sun",
        dark: "fa-moon",
        system: "fa-circle-half-stroke"
      };
      function color_mode_choice(value) {
        if (value == "light" || value == "dark" || value == "system")
          return value;
        return void 0;
      }
      exports.color_mode_choice = color_mode_choice;
      function declared_color_modes(declared) {
        let words = declared.toLowerCase().replace(/["']/g, " ").split(/[\s,]+/);
        let light = words.includes("light");
        let dark = words.includes("dark");
        if (dark && light)
          return ["light", "dark"];
        return dark ? ["dark"] : ["light"];
      }
      function resolve_color_mode(declared, stored, system_dark) {
        var _a;
        let modes = declared_color_modes(declared);
        if (modes.length == 1)
          return { mode: modes[0], choice: modes[0], menu: false, icon: exports.COLOR_MODE_ICONS[modes[0]] };
        let choice = (_a = color_mode_choice(stored)) !== null && _a !== void 0 ? _a : "system";
        let mode = choice == "system" ? system_dark ? "dark" : "light" : choice;
        return {
          mode,
          choice,
          menu: true,
          icon: exports.COLOR_MODE_ICONS[choice]
        };
      }
      exports.resolve_color_mode = resolve_color_mode;
      exports.COLOR_MODE_COOKIE = "educates-color-mode";
      function color_mode_from_cookies(cookies) {
        for (let cookie of cookies.split(";")) {
          let separator = cookie.indexOf("=");
          if (separator != -1 && cookie.slice(0, separator).trim() == exports.COLOR_MODE_COOKIE)
            return color_mode_choice(cookie.slice(separator + 1).trim());
        }
        return void 0;
      }
      exports.color_mode_from_cookies = color_mode_from_cookies;
      var COLOR_MODE_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;
      function color_mode_cookie(choice, options) {
        let attributes = [`${exports.COLOR_MODE_COOKIE}=${choice}`];
        if (options.domain)
          attributes.push(`Domain=${options.domain}`);
        attributes.push("Path=/", `Max-Age=${COLOR_MODE_COOKIE_MAX_AGE}`);
        if (options.secure)
          attributes.push("SameSite=None", "Secure");
        else
          attributes.push("SameSite=Lax");
        return attributes.join("; ");
      }
      exports.color_mode_cookie = color_mode_cookie;
    }
  });

  // build/frontend/scripts/color-mode-page.js
  var require_color_mode_page = __commonJS({
    "build/frontend/scripts/color-mode-page.js"(exports) {
      "use strict";
      Object.defineProperty(exports, "__esModule", { value: true });
      exports.set_color_mode = exports.page_color_mode = exports.SYSTEM_PREFERS_DARK = exports.COLOR_MODE_ATTRIBUTE = exports.COLOR_MODES_PROPERTY = void 0;
      var color_mode_1 = require_color_mode();
      exports.COLOR_MODES_PROPERTY = "--educates-color-modes";
      exports.COLOR_MODE_ATTRIBUTE = "data-bs-theme";
      exports.SYSTEM_PREFERS_DARK = "(prefers-color-scheme: dark)";
      function page_color_mode(choice) {
        let declared = getComputedStyle(document.documentElement).getPropertyValue(exports.COLOR_MODES_PROPERTY);
        let stored = choice !== null && choice !== void 0 ? choice : (0, color_mode_1.color_mode_from_cookies)(document.cookie);
        return (0, color_mode_1.resolve_color_mode)(declared, stored, window.matchMedia(exports.SYSTEM_PREFERS_DARK).matches);
      }
      exports.page_color_mode = page_color_mode;
      function set_color_mode(doc, mode) {
        let root = doc.documentElement;
        if (root.getAttribute(exports.COLOR_MODE_ATTRIBUTE) != mode)
          root.setAttribute(exports.COLOR_MODE_ATTRIBUTE, mode);
      }
      exports.set_color_mode = set_color_mode;
    }
  });

  // build/frontend/scripts/color-mode-menu.js
  var require_color_mode_menu = __commonJS({
    "build/frontend/scripts/color-mode-menu.js"(exports) {
      "use strict";
      Object.defineProperty(exports, "__esModule", { value: true });
      exports.ColorModeMenu = exports.store_color_mode_choice = void 0;
      var color_mode_1 = require_color_mode();
      var color_mode_page_1 = require_color_mode_page();
      var bar_tooltips_1 = require_bar_tooltips();
      function store_color_mode_choice(choice, domain) {
        let secure = window.location.protocol == "https:";
        document.cookie = (0, color_mode_1.color_mode_cookie)(choice, { domain, secure });
        if ((0, color_mode_1.color_mode_from_cookies)(document.cookie) != choice)
          document.cookie = (0, color_mode_1.color_mode_cookie)(choice, { secure });
      }
      exports.store_color_mode_choice = store_color_mode_choice;
      var MENU_LABEL = "Light or dark mode";
      var CHOICE_LABELS = [
        ["light", "Light"],
        ["dark", "Dark"],
        ["system", "System"]
      ];
      function element(tag, classes, attributes = {}, children = []) {
        let made = document.createElement(tag);
        made.setAttribute("class", classes);
        for (let [name, value] of Object.entries(attributes))
          made.setAttribute(name, value);
        made.append(...children);
        return made;
      }
      function build_color_mode_menu(menu, button_class) {
        let hidden = { "aria-hidden": "true" };
        let label = (text) => {
          let span = element("span", "color-mode-label");
          span.textContent = text;
          return span;
        };
        let items = CHOICE_LABELS.map(([choice, text]) => element("button", "dropdown-item d-flex align-items-center", { "type": "button", "role": "menuitemradio", "aria-checked": "false", "data-color-mode": choice }, [
          element("span", "fa fa-fw me-2 color-mode-icon", hidden),
          label(text),
          element("span", "fa fa-check fa-fw ms-auto ps-3 color-mode-check invisible", hidden)
        ]));
        menu.replaceChildren(element("button", ["btn btn-sm", button_class].filter((c) => c).join(" "), { "id": "color-mode-button", "type": "button", "aria-label": MENU_LABEL, "data-bs-toggle": "dropdown", "aria-haspopup": "true", "aria-expanded": "false" }, [
          element("span", "fa", hidden),
          element("span", "dropdown-button-tooltip", Object.assign({ "id": "color-mode-tooltip", "title": MENU_LABEL }, hidden))
        ]), element("div", "dropdown-menu dropdown-menu-end", { "role": "menu", "aria-labelledby": "color-mode-button" }, items));
      }
      var ColorModeMenu = class {
        constructor(menu, options = {}) {
          var _a, _b;
          this.menu = menu;
          this.options = options;
          this.choice = (0, color_mode_1.color_mode_from_cookies)(document.cookie);
          build_color_mode_menu(menu, options.button_class);
          this.button = menu.querySelector("#color-mode-button");
          this.items = Array.from(menu.querySelectorAll("[data-color-mode]"));
          for (let item of this.items) {
            let choice = (0, color_mode_1.color_mode_choice)((_a = item.getAttribute("data-color-mode")) !== null && _a !== void 0 ? _a : void 0);
            if (!choice)
              continue;
            (_b = item.querySelector(".color-mode-icon")) === null || _b === void 0 ? void 0 : _b.classList.add(color_mode_1.COLOR_MODE_ICONS[choice]);
            item.addEventListener("click", () => this.choose(choice));
          }
          if (options.tooltip) {
            (0, bar_tooltips_1.show_tooltip_on_keyboard_focus)(this.button, options.tooltip);
            (0, bar_tooltips_1.hide_tooltip_while_menu_open)(this.button, options.tooltip);
          }
          window.matchMedia(color_mode_page_1.SYSTEM_PREFERS_DARK).addEventListener("change", () => this.update());
          this.update();
        }
        choose(choice) {
          this.choice = choice;
          store_color_mode_choice(choice, this.options.domain);
          this.update();
        }
        // Sets the page's mode, and shows the menu with the icon and the check
        // of the choice in force.
        update() {
          var _a, _b, _c, _d;
          let state = (0, color_mode_page_1.page_color_mode)(this.choice);
          (0, color_mode_page_1.set_color_mode)(document, state.mode);
          this.menu.classList.toggle("d-none", !state.menu);
          let icon = (_a = this.button) === null || _a === void 0 ? void 0 : _a.querySelector(".fa");
          icon === null || icon === void 0 ? void 0 : icon.classList.remove(...Object.values(color_mode_1.COLOR_MODE_ICONS));
          icon === null || icon === void 0 ? void 0 : icon.classList.add(state.icon);
          for (let item of this.items) {
            let checked = item.getAttribute("data-color-mode") == state.choice;
            item.setAttribute("aria-checked", checked ? "true" : "false");
            (_b = item.querySelector(".color-mode-check")) === null || _b === void 0 ? void 0 : _b.classList.toggle("invisible", !checked);
          }
          (_d = (_c = this.options).shown) === null || _d === void 0 ? void 0 : _d.call(_c, state);
          return state;
        }
      };
      exports.ColorModeMenu = ColorModeMenu;
    }
  });

  // build/frontend/scripts/training-portal-color-mode.js
  var require_training_portal_color_mode = __commonJS({
    "build/frontend/scripts/training-portal-color-mode.js"(exports) {
      Object.defineProperty(exports, "__esModule", { value: true });
      var bar_tooltips_1 = require_bar_tooltips();
      var color_mode_menu_1 = require_color_mode_menu();
      var color_mode_page_1 = require_color_mode_page();
      function show_color_mode() {
        (0, color_mode_page_1.set_color_mode)(document, (0, color_mode_page_1.page_color_mode)().mode);
      }
      var prefers_dark = window.matchMedia(color_mode_page_1.SYSTEM_PREFERS_DARK);
      show_color_mode();
      prefers_dark.addEventListener("change", show_color_mode);
      document.addEventListener("DOMContentLoaded", () => {
        let menu = document.getElementById("color-mode-menu");
        if (!menu)
          return;
        prefers_dark.removeEventListener("change", show_color_mode);
        let Tooltip = typeof bootstrap == "undefined" ? void 0 : bootstrap.Tooltip;
        new color_mode_menu_1.ColorModeMenu(menu, {
          domain: document.body.dataset.ingressDomain || void 0,
          tooltip: () => Tooltip === null || Tooltip === void 0 ? void 0 : Tooltip.getInstance(document.getElementById("color-mode-tooltip"))
        });
        let tooltip_span = document.getElementById("color-mode-tooltip");
        if (tooltip_span && Tooltip)
          new Tooltip(tooltip_span, bar_tooltips_1.BAR_TOOLTIP_OPTIONS);
      });
    }
  });
  require_training_portal_color_mode();
})();
