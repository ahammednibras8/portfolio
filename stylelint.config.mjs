export default {
  extends: ["stylelint-config-standard", "stylelint-config-html/astro"],
  rules: {
    "at-rule-no-unknown": [
      true,
      { ignoreAtRules: ["plugin", "source", "theme"] },
    ],
  },
  ignoreFiles: [
    ".astro/**",
    "coverage/**",
    "dist/**",
    "node_modules/**",
    "playwright-report/**",
    "test-results/**",
  ],
};
