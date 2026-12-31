/** @type {import('extension').FileConfig} */
export default {
  browser: {
    // Safari ships the extension inside an app. This ID cannot change once you publish.
    // It has to end in the name from the manifest, with hyphens for spaces.
    safari: { bundleId: "com.example.Browser-Extension-Boilerplate" },
  },
  commands: {
    dev: {
      startingUrl: "https://example.com",
      // Keeps storage between runs. Other programs on this computer can control the
      // dev browser, so sign in only with test accounts.
      persistProfile: true,
    },
  },
};
