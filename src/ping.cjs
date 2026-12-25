'use strict';

const { runCommand } = require("./run-command.cjs");

async function pingAddress(address) {
  const result = await runCommand(
    "ping.exe",
    ["-n", "1", "-w", "250", address],
    2_000,
  ).catch(() => ({ code: 1 }));
  return result.code === 0;
}

async function pingSweep(addresses, concurrency = 32) {
  let nextIndex = 0;
  const workers = Array.from(
    { length: Math.min(concurrency, addresses.length) },
    async () => {
      while (nextIndex < addresses.length) {
        const index = nextIndex;
        nextIndex += 1;
        await pingAddress(addresses[index]);
      }
    },
  );
  await Promise.all(workers);
}

module.exports = { pingAddress, pingSweep };
