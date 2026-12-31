// What the previewed pages of a workshop session share.

import { gateway } from "../../lib/checkout.ts";

// The session they say they are of, by the names which both the workshop
// gateway and the instructions know its values by.
export const session = {
  workshop_name: "theme-tuner",
  workshop_alias: "theme-tuner",
  session_namespace: "theme-tuner-w01-s001",
  workshop_namespace: "theme-tuner-w01",
  training_portal: "theme-tuner",
  ingress_domain: "127.0.0.1",
  ingress_protocol: "http",
  ingress_port_suffix: "",
  restart_url: "/",
  google_tracking_id: "",
  clarity_tracking_id: "",
  amplitude_tracking_id: "",
};

// The script which sets the colour mode of each, by the address the gateway
// serves it at.
export const colorModeScript = {
  "/static/scripts/educates-color-mode.min.js": `${gateway}/src/frontend/scripts/color-mode-script.ts`,
};
