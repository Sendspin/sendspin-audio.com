const { readdirSync, readFileSync } = require("node:fs");
const path = require("node:path");

const SPEC_DIR = path.join(__dirname, "..", "spec");

// Released spec versions, newest first, from the files script/sync-spec writes.
module.exports = () =>
  readdirSync(SPEC_DIR)
    .filter((file) => file.endsWith(".md"))
    .map((file) => {
      const text = readFileSync(path.join(SPEC_DIR, file), "utf8");
      const released = text.match(/^released: "(\d{4}-\d{2}-\d{2})"$/m);
      if (!released) throw new Error(`src/spec/${file}: missing released date`);
      const version = file.slice(0, -3);
      return { version, released: released[1], url: `/spec/${version}/` };
    })
    .sort((a, b) => b.released.localeCompare(a.released));
