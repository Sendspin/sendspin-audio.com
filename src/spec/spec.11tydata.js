module.exports = {
  layout: "base",
  // Keep the synced text out of Liquid so the frozen pages render exactly as released.
  templateEngineOverride: "md",
  mermaid: true,
  description: "Technical specification for the Sendspin music experience protocol.",
  eleventyComputed: {
    permalink: (data) => `/spec/${data.version}/`,
    title: (data) => `Sendspin Protocol Specification ${data.version}`,
  },
};
