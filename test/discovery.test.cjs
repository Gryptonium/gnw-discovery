'use strict';

const assert = require("node:assert/strict");
const { mkdtempSync, readFileSync } = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const ipv4 = require("../src/ipv4.cjs");
const { parseArp, parseDefaultRoute, parseSsid } = require("../src/parsers.cjs");
const { detectDeviceType, lookupVendor } = require("../src/devices.cjs");
const { fingerprintNetwork, profileMatchesNetwork } = require("../src/network.cjs");
const { enroll, forget, scan } = require("../src/discovery.cjs");
const { readStore } = require("../src/store.cjs");

const arp = (extra = "") => `
Interface: 192.168.50.10 --- 0x5
  Internet Address      Physical Address      Type
  192.168.50.1          00-50-56-00-00-01     dynamic
  192.168.50.20         02-00-00-00-00-20     dynamic
${extra}  192.168.50.255        ff-ff-ff-ff-ff-ff     static
  224.0.0.22            01-00-5e-00-00-16     static

Interface: 10.0.0.5 --- 0x9
  10.0.0.1              02-00-00-00-00-99     dynamic
`;

function fakeNetwork(overrides = {}) {
  const network = {
    interfaceAddress: "192.168.50.10", interfaceMac: "02:00:00:00:00:10",
    gateway: "192.168.50.1", gatewayMac: "00:50:56:00:00:01", ssid: "Example",
    detectedCidr: "192.168.50.0/24", discoveryCidr: "192.168.50.0/24", ...overrides,
  };
  network.fingerprint = fingerprintNetwork(network);
  return network;
}

function setup(network = fakeNetwork()) {
  const calls = { swept: null };
  const sys = {
    detectCurrentNetwork: async () => network,
    pingAddress: async () => true,
    pingSweep: async (addresses) => { calls.swept = addresses; },
    readArp: async () => sys.arpOutput,
    resolveHostname: async (ip) => (ip.endsWith(".20") ? "galaxy-phone" : ""),
    hostname: () => "test-laptop",
    arpOutput: arp(),
  };
  return { calls, sys, file: path.join(mkdtempSync(path.join(os.tmpdir(), "gnw-")), "networks.json") };
}

test("discovery is never wider than a /24", () => {
  assert.equal(ipv4.discoveryCidr("10.4.7.9", "255.0.0.0"), "10.4.7.0/24");
  assert.equal(ipv4.addressesInCidr("10.4.7.0/24").length, 254);
  assert.throws(() => ipv4.addressesInCidr("10.4.0.0/16"));
});

test("only private IPv4 ranges are accepted", () => {
  for (const ip of ["10.0.0.1", "172.16.0.1", "172.31.0.1", "192.168.1.1"]) assert.ok(ipv4.isPrivateIpv4(ip));
  for (const ip of ["8.8.8.8", "172.32.0.1", "not-an-ip"]) assert.ok(!ipv4.isPrivateIpv4(ip));
});

test("Windows command output is parsed", () => {
  assert.deepEqual(parseDefaultRoute("  0.0.0.0   0.0.0.0   192.168.50.1   192.168.50.10   35\n"),
    { gateway: "192.168.50.1", interfaceAddress: "192.168.50.10", metric: 35 });
  assert.equal(parseSsid("    SSID                   : Example\n    BSSID : 02:00:00:00:00:01"), "Example");
  assert.equal(parseArp(arp(), "192.168.50.10").length, 4);
  assert.equal(parseArp(arp(), "10.0.0.5").length, 1);
});

test("vendor and type lookups work", () => {
  assert.match(lookupVendor("00:50:56:00:00:01"), /VMware/);
  assert.equal(lookupVendor("02:00:00:00:00:01"), "");
  assert.equal(detectDeviceType("", "", "gateway"), "router");
  assert.equal(detectDeviceType("galaxy-phone", "", "device"), "phone");
});

test("enrolling needs an ownership confirmation", async () => {
  const { sys, file } = setup();
  await assert.rejects(enroll("Home", false, { sys, file }), /own or administer/);
  assert.deepEqual((await readStore(file)).networks, []);
});

test("an unknown network is refused before any ping is sent", async () => {
  const { sys, file, calls } = setup();
  await assert.rejects(scan({ sys, file }), /must be enrolled/);
  assert.equal(calls.swept, null);
});

test("a different network does not match an enrolled one", async () => {
  const { sys, file, calls } = setup();
  await enroll("Home", true, { sys, file });
  sys.detectCurrentNetwork = async () => fakeNetwork({ gatewayMac: "02:00:00:00:00:77" });
  await assert.rejects(scan({ sys, file }), /must be enrolled/);
  assert.equal(calls.swept, null);
});

test("matching falls back to stable identity when the gateway MAC is unknown", () => {
  const profile = fakeNetwork();
  assert.ok(profileMatchesNetwork(profile, fakeNetwork({ gatewayMac: "" })));
  assert.ok(!profileMatchesNetwork(profile, fakeNetwork({ gatewayMac: "", ssid: "Other" })));
});

test("scan lists devices, sets a baseline, then flags newcomers", async () => {
  const { sys, file } = setup();
  await enroll("Home", true, { sys, file });
  const first = await scan({ sys, file });
  assert.deepEqual(first.devices.map((d) => d.ip), ["192.168.50.1", "192.168.50.10", "192.168.50.20"]);
  assert.ok(first.devices.every((d) => !d.isNew));
  sys.arpOutput = arp("  192.168.50.30         02-00-00-00-00-30     dynamic\n");
  const second = await scan({ sys, file });
  assert.deepEqual(second.devices.filter((d) => d.isNew).map((d) => d.ip), ["192.168.50.30"]);
  assert.equal(second.devices[0].firstSeen, first.devices[0].firstSeen);
});

test("forget removes the network and its history", async () => {
  const { sys, file } = setup();
  const profile = await enroll("Home", true, { sys, file });
  await scan({ sys, file });
  await forget(profile.id, { file });
  assert.ok(!readFileSync(file, "utf8").includes("192.168.50"));
});
