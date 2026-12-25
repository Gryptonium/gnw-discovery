'use strict';

const { reverse } = require("node:dns/promises");
const OUI_VENDORS = require("../data/oui.json");
const { runCommand } = require("./run-command.cjs");

function lookupVendor(mac) {
  return mac ? OUI_VENDORS[mac.toUpperCase().slice(0, 8)] || "" : "";
}

async function resolveHostname(address) {
  // Strategy 1: DNS PTR lookup (fast, 650ms timeout)
  try {
    const names = await Promise.race([
      reverse(address),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("dns-timeout")), 650),
      ),
    ]);
    if (names[0]) return names[0];
  } catch {}

  // Strategy 2: ping -a (uses Windows NetBIOS/LLMNR/mDNS stack)
  try {
    const result = await runCommand("ping.exe", ["-a", "-n", "1", "-w", "1000", address], 1500);
    const match = result.stdout.match(/Pinging\s+(.+?)\s+\[/);
    if (match) {
      const name = match[1].trim();
      if (name && name !== address) return name;
    }
  } catch {}

  return "";
}

function detectDeviceType(hostname, vendor, role) {
  if (role === 'gateway') return 'router';
  const h = (hostname || '').toLowerCase();
  const v = (vendor || '').toLowerCase();

  // Phones
  if (/galaxy|iphone|pixel|redmi|tecno|oppo|vivo|realme|oneplus|moto|nokia|xiaomi|android|ios|huawei.*(?:phone|yd|nova|pd)|samsung.*(?:galaxy|phone)|sony.*xperia/i.test(h)) return 'phone';
  if (/galaxy|pixel|iphone|redmi|tecno|oppo|vivo|realme|oneplus|xiaomi|nokia|honor|zte|meizu|nothing|iqoo|poco|infinix|motorola|lenovo.*mobile|samsung.*mobile/i.test(v)) return 'phone';

  // Routers / network gear
  if (/router|gateway|cpe|wrt|archer|rt-|wr-|ap-|unifi|ubnt|eero|orbi|decob|velop|mesh|openwrt|ddwrt|asus.*rt-|netgear.*(?:rd|orbi)|tplink.*(?:archer|deco)/i.test(h)) return 'router';
  if (/ubnt|ubiquiti|cisco|netgear|tp-link|tplink|mikrotik|aruba|meraki|fortinet|juniper|dlink|d-link|zyxel/i.test(v)) return 'router';

  // Laptops / desktops
  if (/desktop|laptop|macbook|imac|thinkpad|xps|inspiron|pavilion|omen|latitude|precision|surface|probook|elitebook|zenbook|vivobook|mac-mini|mac-studio|raspberry/i.test(h)) return 'laptop';
  if (/microsoft.*surface/i.test(v)) return 'laptop';

  // IoT / smart home
  if (/tuya|smart|esp|zigbee|hue|echo|alexa|nest|ring|camera|doorbell|thermostat|sonoff|wiz|kasa|wyze|blink|tplink.*smart|meross|govee|nanoleaf|lifx|ikea.*tradfri|aqara|switchbot|roborock|roomba|dreame|ecovacs|robot|vacuum|bulb|sensor|plug|switch.*smart|power.*strip/i.test(h)) return 'iot';
  if (/tuya|espressif|shelly|sonoff|amcrest|wyze|blink|reolink|tp-link.*smart|kasa/i.test(v)) return 'iot';

  // TVs / media
  if (/roku|firetv|fire-tv|appletv|apple-tv|chromecast|smarttv|smart-tv|shield|bravia|tv-|lg-tv|samsung-tv|fire stick|echo show|shield/i.test(h)) return 'tv';
  if (/roku|amazon.*fire|google.*chromecast|sony.*tv|samsung.*tv|lg.*tv|vizio/i.test(v)) return 'tv';

  // Printers
  if (/printer|laserjet|inkjet|deskjet|officejet|canon|epson|brother|xerox|ricoh|sharp|mfp|all-in-one/i.test(h)) return 'printer';
  if (/canon|epson|brother|xerox|ricoh|sharp|hp.*print|lexmark|konica/i.test(v)) return 'printer';

  // Gaming
  if (/playstation|ps[345]|xbox|switch|nintendo|steam.*deck|rog/i.test(h)) return 'gaming';
  if (/sony.*interactive|microsoft.*xbox|nintendo/i.test(v)) return 'gaming';

  return 'device';
}

module.exports = { detectDeviceType, lookupVendor, resolveHostname };
