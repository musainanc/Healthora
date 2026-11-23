module.exports = {
  ci: {
    collect: {
      staticDistDir: "./node_modules/.cache/healthora-lighthouse/dist",
      url: ["http://127.0.0.1/"],
      numberOfRuns: 3,
      settings: {
        onlyCategories: ["performance", "accessibility", "best-practices"],
      },
    },
    upload: {
      target: "filesystem",
      outputDir: "./node_modules/.cache/healthora-lighthouse/reports",
    },
  },
};
