'use strict';

const { mkdir, readFile, rename, writeFile } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

const defaultFile = path.join(os.homedir(), ".gnw-discovery", "networks.json");

async function readStore(file = defaultFile) {
  try {
    const data = JSON.parse(await readFile(file, "utf8"));
    return { networks: Array.isArray(data.networks) ? data.networks : [] };
  } catch (error) {
    if (error.code === "ENOENT") return { networks: [] };
    throw new Error(`Could not read ${file}: ${error.message}`);
  }
}

async function writeStore(store, file = defaultFile) {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp`;
  await writeFile(temporary, JSON.stringify(store, null, 2), "utf8");
  await rename(temporary, file);
}

module.exports = { defaultFile, readStore, writeStore };
