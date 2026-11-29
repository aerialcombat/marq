# marq.lol on the Compute host

The web editor is a static site. On the Compute host a small Python file server
serves `~/marq-site/current` on `127.0.0.1:8482`, and a Cloudflare Tunnel
(`marq`, in the same Cloudflare account as the `marq.lol` zone) publishes it at
`https://marq.lol` and `https://www.marq.lol`. Nothing listens on a public or LAN
interface.

```
browser ── Cloudflare (TLS, cache) ── tunnel "marq" ── 127.0.0.1:8482 ── ~/marq-site/current → releases/<commit>
```

## Deploy

```sh
scripts/deploy-web.sh
```

It builds `dist-web/`, uploads it to `~/marq-site/releases/<commit>`, switches
the `current` symlink, keeps the five newest releases and checks the site.

Roll back by pointing `current` at an earlier release:

```sh
ssh deej@100.90.71.54 'cd ~/marq-site && ls -t releases && ln -sfn releases/<commit> current.new && mv -T current.new current'
```

## One-time setup (already done)

1. Create the tunnel with the origin cert for that Cloudflare account:
   `cloudflared --origincert ~/.cloudflared/cert-deejonline.com.pem tunnel create marq`.
   Its credentials stay in `~/.cloudflared/<tunnel-id>.json` on the host and are never committed.
2. Point DNS at it: proxied `CNAME` records for `marq.lol` and `www.marq.lol` to
   `<tunnel-id>.cfargotunnel.com`.
3. Copy `marq.yml` to `~/.cloudflared/`, and the two `.service` files to
   `~/.config/systemd/user/`, then:
   `systemctl --user daemon-reload && systemctl --user enable --now marq-site marq-tunnel`.

Check it: `systemctl --user status marq-site marq-tunnel`, and `curl -sI https://marq.lol/`.

## Cloudflare

- **Zone:** `marq.lol` is registered at Spaceship, with its nameservers pointed
  at Cloudflare (`chip` and `veronica.ns.cloudflare.com`). It lives in the same
  Cloudflare account as `deejonline.com`, which is why
  `cert-deejonline.com.pem` can manage its tunnel.
- **DNS:** two proxied `CNAME` records, for `marq.lol` and `www.marq.lol`, point
  to `2cd61952-414b-4e98-a7b8-22a5a53357ab.cfargotunnel.com`. They were created
  through the Cloudflare API with the DNS token in
  `/etc/letsencrypt/cloudflare-oozoo.env` on Compute (`OOOCORP_DNS_TOKEN`, root
  only; never print it). That token can edit DNS records and the zone's settings,
  but not trigger an activation check.
- **Zone settings:** SSL mode *Full*; *Always Use HTTPS* is on, so `http://`
  redirects to `https://`. Cloudflare issues the edge certificate itself.

## Troubleshooting

- **"Could not resolve host" on one machine while it works elsewhere.** If that
  machine looked the name up before the zone was active, its OS is caching the
  old "not found" answer. On macOS, clear it with
  `sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder`. The `!`
  prompt in Claude Code can't ask for a password, so run it in Terminal or
  through `osascript … with administrator privileges`. Browsers keep their own
  DNS cache (`chrome://net-internals/#dns`). To confirm the site is up without
  local DNS, run `dig +short marq.lol @1.1.1.1`, then
  `curl --resolve marq.lol:443:<ip> https://marq.lol/`.
- **TLS handshake failure right after setup.** Cloudflare's edge certificate for
  a newly activated zone takes a few minutes to issue.
- **502 or 1033 from Cloudflare.** The tunnel or the file server is down. Check
  `systemctl --user status marq-site marq-tunnel` and
  `journalctl --user -u marq-tunnel -n 50`.
