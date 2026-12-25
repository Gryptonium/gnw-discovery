'use strict';

const net = require("node:net");

function ipv4Number(address) {
  if (net.isIP(address) !== 4) throw new Error("Invalid IPv4 address.");
  return address
    .split(".")
    .map(Number)
    .reduce((value, octet) => ((value << 8) | octet) >>> 0, 0);
}

function numberIpv4(value) {
  return [24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join(".");
}

function prefixFromNetmask(netmask) {
  const binary = ipv4Number(netmask).toString(2).padStart(32, "0");
  if (!/^1*0*$/.test(binary)) throw new Error("Unsupported subnet mask.");
  return binary.indexOf("0") === -1 ? 32 : binary.indexOf("0");
}

function networkAddress(address, netmask) {
  return numberIpv4(ipv4Number(address) & ipv4Number(netmask));
}

function discoveryCidr(address, netmask) {
  const detectedPrefix = prefixFromNetmask(netmask);
  const safePrefix = Math.max(24, detectedPrefix);
  const mask = safePrefix === 0 ? 0 : (0xffffffff << (32 - safePrefix)) >>> 0;
  return `${numberIpv4(ipv4Number(address) & mask)}/${safePrefix}`;
}

function isPrivateIpv4(address) {
  if (net.isIP(address) !== 4) return false;
  const [a, b] = address.split(".").map(Number);
  return (
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

function addressesInCidr(cidr) {
  const [base, prefixText] = cidr.split("/");
  const prefix = Number(prefixText);
  if (prefix < 24 || prefix > 30) throw new Error("Discovery is limited to /24 or smaller networks.");
  const baseNumber = ipv4Number(base);
  const count = 2 ** (32 - prefix);
  return Array.from({ length: Math.max(0, count - 2) }, (_, index) =>
    numberIpv4(baseNumber + index + 1),
  );
}

module.exports = { ipv4Number, numberIpv4, prefixFromNetmask, networkAddress, discoveryCidr, isPrivateIpv4, addressesInCidr };
