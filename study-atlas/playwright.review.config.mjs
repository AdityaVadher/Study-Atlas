import config from "./playwright.config.mjs";

const previewConfig = {
  ...config,
  testDir: "./tests/review",
  timeout: 0,
  use: {
    ...config.use,
    viewport: null,
    screenshot: "off",
  },
};

export default previewConfig;
