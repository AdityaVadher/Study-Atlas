import config from "./playwright.config.mjs";

export default {
  ...config,
  testDir: "./tests/review",
  timeout: 0,
  use: {
    ...config.use,
    viewport: null,
    screenshot: "off",
  },
};
