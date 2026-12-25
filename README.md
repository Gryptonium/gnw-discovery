# GNW Discovery

See which devices are on your own Windows home or small-office network, and spot new ones. It has no runtime dependencies and sends no data to any cloud service.

GNW Discovery is the open-source device-discovery component of **Gryptonium Network Watch (GNW)**. GNW's packet capture, dashboard and other features are a separate commercial product and are not included here.

## Why

Many network scanners will scan whatever network you happen to join. GNW Discovery refuses to scan until you enroll a network and confirm that you own or administer it.

## Use

Requires Windows and Node.js 20 or later.

```powershell
git clone https://github.com/Gryptonium/gnw-discovery.git
cd gnw-discovery
node bin/gnw-discovery.cjs status
node bin/gnw-discovery.cjs enroll "Home Wi-Fi" --i-own-this-network
node bin/gnw-discovery.cjs scan
```

Add `--json` to `scan` for machine-readable output. `list` shows enrolled networks and `forget <network-id>` removes one with its history. The first scan sets the baseline; later scans mark unfamiliar devices as `NEW`.

## Safety boundaries

- Networks that aren't enrolled are never scanned.
- Only private IPv4 networks are supported, at most one /24 (254 addresses) at a time.
- It does not scan ports, log in to devices or capture traffic.
- Scans run only when you start them.

## Privacy

Network names and device MAC addresses are stored only on your computer, in `%USERPROFILE%\.gnw-discovery\networks.json`. Looking up device names uses your configured DNS server.

## Limitations

- Devices that never answer the computer's address lookups can be missed.
- Phones that use random MAC addresses may appear as new devices and have no vendor name.
- Device types are guesses based on names and vendors.
- Detecting the Wi-Fi name and hostnames relies on English-language Windows command output.

## Contributing

Run `npm test` before opening a pull request. Please remove real MAC addresses, network names and hostnames from bug reports.

## License

[MIT](LICENSE). `data/oui.json` is derived from the IEEE Registration Authority's public OUI assignments.
