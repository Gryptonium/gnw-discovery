#!/usr/bin/env node
'use strict';

const { parseArgs } = require("node:util");
const { enroll, forget, scan } = require("../src/discovery.cjs");
const { detectCurrentNetwork } = require("../src/network.cjs");
const { readStore } = require("../src/store.cjs");

const usage = `Usage:
  gnw-discovery status
  gnw-discovery enroll "Home Wi-Fi" --i-own-this-network
  gnw-discovery scan [--json]
  gnw-discovery list
  gnw-discovery forget <network-id>`;

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      "i-own-this-network": { type: "boolean", default: false },
      json: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  const [command, argument] = positionals;
  if (values.help || !command) return console.log(usage);
  if (process.platform !== "win32") throw new Error("GNW Discovery currently supports Windows only.");

  if (command === "status") {
    const network = await detectCurrentNetwork();
    if (!network) return console.log("No supported private network is connected.");
    console.log(`${network.displayName}\nGateway:  ${network.gateway}\nBoundary: ${network.discoveryCidr}`);
  } else if (command === "enroll") {
    const profile = await enroll(argument, values["i-own-this-network"]);
    console.log(`Enrolled "${profile.name}" (${profile.discoveryCidr}).`);
  } else if (command === "scan") {
    const result = await scan();
    if (values.json) return console.log(JSON.stringify(result, null, 2));
    console.log(`${result.network}: ${result.devices.length} device(s) in ${result.boundary}`);
    console.table(
      result.devices.map(({ ip, mac, hostname, vendor, type, isNew }) => ({
        ip, mac, hostname, vendor, type, new: isNew ? "NEW" : "",
      })),
    );
  } else if (command === "list") {
    const { networks } = await readStore();
    console.table(networks.map(({ id, name, discoveryCidr }) => ({ id, name, discoveryCidr })));
  } else if (command === "forget") {
    await forget(argument);
    console.log("Network and its device history removed.");
  } else {
    throw new Error(`Unknown command: ${command}\n\n${usage}`);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
