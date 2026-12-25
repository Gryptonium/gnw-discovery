'use strict';

const crypto = require("node:crypto");
const os = require("node:os");
const { discoveryCidr, isPrivateIpv4, networkAddress, prefixFromNetmask } = require("./ipv4.cjs");
const { parseArp, parseDefaultRoute, parseSsid } = require("./parsers.cjs");
const { runCommand } = require("./run-command.cjs");

function activeIpv4Interfaces() {
  const result = [];
  for (const [name, entries] of Object.entries(os.networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family !== "IPv4" || entry.internal || !isPrivateIpv4(entry.address)) continue;
      result.push({
        name,
        address: entry.address,
        netmask: entry.netmask,
        mac: String(entry.mac || "").toUpperCase(),
      });
    }
  }
  return result;
}

function fingerprintNetwork(network) {
  const stable = [
    network.ssid || "no-ssid",
    network.gatewayMac || "no-gateway-mac",
    network.gateway,
    network.detectedCidr,
  ].join("|");
  return crypto.createHash("sha256").update(stable).digest("hex").slice(0, 20);
}

function profileMatchesNetwork(profile, network) {
  if (network.gatewayMac) return profile.fingerprint === network.fingerprint;
  // Gateway MAC unresolvable (fresh reconnect/wake): compare stable identity.
  return (
    (profile.ssid || "") === (network.ssid || "") &&
    profile.gateway === network.gateway &&
    profile.detectedCidr === network.detectedCidr
  );
}

async function detectCurrentNetwork() {
  const [routeResult, ssidResult, arpResult] = await Promise.all([
    runCommand("route.exe", ["print", "-4"]).catch(() => ({ stdout: "" })),
    runCommand("netsh.exe", ["wlan", "show", "interfaces"]).catch(() => ({ stdout: "" })),
    runCommand("arp.exe", ["-a"]).catch(() => ({ stdout: "" })),
  ]);
  const route = parseDefaultRoute(routeResult.stdout || "");
  if (!route || !isPrivateIpv4(route.interfaceAddress)) {
    return null;
  }
  const networkInterface = activeIpv4Interfaces().find(
    (item) => item.address === route.interfaceAddress,
  );
  if (!networkInterface) {
    return null;
  }
  const neighbors = parseArp(arpResult.stdout || "", route.interfaceAddress);
  const gatewayMac = neighbors.find((item) => item.ip === route.gateway)?.mac || "";
  const prefix = prefixFromNetmask(networkInterface.netmask);
  const network = {
    interfaceName: networkInterface.name,
    interfaceAddress: networkInterface.address,
    interfaceMac: networkInterface.mac,
    netmask: networkInterface.netmask,
    gateway: route.gateway,
    gatewayMac,
    ssid: parseSsid(ssidResult.stdout || ""),
    detectedCidr: `${networkAddress(networkInterface.address, networkInterface.netmask)}/${prefix}`,
    discoveryCidr: discoveryCidr(networkInterface.address, networkInterface.netmask),
  };
  network.fingerprint = fingerprintNetwork(network);
  network.displayName = network.ssid || `Private network ${network.detectedCidr}`;
  return network;
}

module.exports = { activeIpv4Interfaces, fingerprintNetwork, profileMatchesNetwork, detectCurrentNetwork };
