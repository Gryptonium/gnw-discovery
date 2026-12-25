'use strict';

function parseDefaultRoute(output) {
  const match = output.match(
    /^\s*0\.0\.0\.0\s+0\.0\.0\.0\s+(\d+\.\d+\.\d+\.\d+)\s+(\d+\.\d+\.\d+\.\d+)\s+(\d+)\s*$/m,
  );
  return match
    ? { gateway: match[1], interfaceAddress: match[2], metric: Number(match[3]) }
    : null;
}

function parseSsid(output) {
  return output.match(/^\s*SSID\s+:\s*(.+?)\s*$/m)?.[1]?.trim() || "";
}

function parseArp(output, interfaceAddress = "") {
  let currentInterface = "";
  const records = [];
  for (const line of output.split(/\r?\n/)) {
    const heading = line.match(/^Interface:\s+(\d+\.\d+\.\d+\.\d+)/i);
    if (heading) {
      currentInterface = heading[1];
      continue;
    }
    const match = line.match(
      /^\s*(\d+\.\d+\.\d+\.\d+)\s+([0-9a-f]{2}(?:-[0-9a-f]{2}){5})\s+(dynamic|static)\s*$/i,
    );
    if (!match || (interfaceAddress && currentInterface !== interfaceAddress)) continue;
    records.push({
      ip: match[1],
      mac: match[2].toUpperCase().replaceAll("-", ":"),
      neighborType: match[3].toLowerCase(),
    });
  }
  return records;
}

module.exports = { parseDefaultRoute, parseSsid, parseArp };
