// The script of the previewed session cover, in place of the training portal's
// session.js, which asks the session whether it is ready until it is, and leaves
// the page when that takes too long. Here the cover stays, with its progress
// bar part of the way.

const byId = (id: string) => document.getElementById(id)!;

// The page calls it by this name.
Object.assign(window, {
  setup_readiness_check() {
    byId("startup-progress-panel").style.visibility = "visible";
    byId("startup-progress-bar").style.width = "40%";
  },
});
