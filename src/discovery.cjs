'use strict';

const crypto = require("node:crypto");
const os = require("node:os");
const { addressesInCidr, ipv4Number } = require("./ipv4.cjs");
const { detectDeviceType, lookupVendor, resolveHostname } = require("./devices.cjs");
const { detectCurrentNetwork, profileMatchesNetwork } = require("./network.cjs");
const { parseArp } = require("./parsers.cjs");
const { pingAddress, pingSweep } = require("./ping.cjs");
const { runCommand } = require("./run-command.cjs");
const { readStore, writeStore } = require("./store.cjs");

// Every system call goes through this object so tests can replace it.
const system = {
  detectCurrentNetwork,
  pingAddress,
  pingSweep,
  readArp: async () => (await runCommand("arp.exe", ["-a"])).stdout,
  resolveHostname,
  hostname: () => os.hostname(),
};

async function enroll(name, confirmedOwnership, { file, sys = system } = {}) {
  if (confirmedOwnership !== true) {
    throw new Error("You must confirm that you own or administer this network.");
  }
  const cleanName = String(name || "").trim().slice(0, 80);
  if (cleanName.length < 2) throw new Error("Give this network a recognizable name.");
  let network = await sys.detectCurrentNetwork();
  if (network && !network.gatewayMac) {
    await sys.pingAddress(network.gateway);
    network = await sys.detectCurrentNetwork();
  }
  if (!network) throw new Error("No supported private network is currently connected.");
  const store = await readStore(file);
  const existing = store.networks.find((item) => profileMatchesNetwork(item, network));
  if (existing) return existing;
  const profile = {
    id: crypto.randomUUID(),
    name: cleanName,
    fingerprint: network.fingerprint,
    ssid: network.ssid,
    gateway: network.gateway,
    detectedCidr: network.detectedCidr,
    discoveryCidr: network.discoveryCidr,
    enrolledAt: new Date().toISOString(),
    seen: {},
  };
  store.networks.push(profile);
  await writeStore(store, file);
  return profile;
}

async function scan({ file, sys = system } = {}) {
  const network = await sys.detectCurrentNetwork();
  if (!network) throw new Error("No supported private network is currently connected.");
  const store = await readStore(file);
  const profile = store.networks.find((item) => profileMatchesNetwork(item, network));
  if (!profile) throw new Error("This network must be enrolled before device discovery.");
  if (profile.discoveryCidr !== network.discoveryCidr) {
    throw new Error("The current network no longer matches its approved discovery boundary.");
  }

  const addresses = addressesInCidr(profile.discoveryCidr);
  const allowed = new Set(addresses);
  await sys.pingSweep(addresses);
  const neighbors = parseArp(await sys.readArp(), network.interfaceAddress).filter(
    (item) => allowed.has(item.ip) && item.mac !== "FF:FF:FF:FF:FF:FF",
  );
  const devices = await Promise.all(
    neighbors.map(async (item) => ({
      ip: item.ip,
      mac: item.mac,
      hostname: await sys.resolveHostname(item.ip),
      vendor: lookupVendor(item.mac),
      role: item.ip === network.gateway ? "gateway" : "device",
    })),
  );
  if (!devices.some((item) => item.ip === network.interfaceAddress)) {
    devices.push({
      ip: network.interfaceAddress,
      mac: network.interfaceMac,
      hostname: sys.hostname(),
      vendor: lookupVendor(network.interfaceMac),
      role: "this-computer",
    });
  }
  devices.sort((a, b) => ipv4Number(a.ip) - ipv4Number(b.ip));

  const scannedAt = new Date().toISOString();
  const firstScan = Object.keys(profile.seen).length === 0;
  for (const device of devices) {
    device.type = detectDeviceType(device.hostname, device.vendor, device.role);
    const previous = profile.seen[device.mac];
    device.isNew = !firstScan && !previous;
    device.firstSeen = previous?.firstSeen ?? scannedAt;
    device.lastSeen = scannedAt;
    profile.seen[device.mac] = { firstSeen: device.firstSeen, lastSeen: scannedAt };
  }
  await writeStore(store, file);
  return { network: profile.name, scannedAt, boundary: profile.discoveryCidr, devices };
}

async function forget(id, { file } = {}) {
  const store = await readStore(file);
  const networks = store.networks.filter((item) => item.id !== id);
  if (networks.length === store.networks.length) throw new Error("Network was not found.");
  await writeStore({ networks }, file);
}

module.exports = { enroll, forget, scan };
