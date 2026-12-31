/** @type {import('extension').FileConfig} */
export default {
  commands: {
    dev: {
      startingUrl: "https://example.com",
      // Keep logins and storage in the dev browser between runs.
      persistProfile: true,
    },
  },
};
