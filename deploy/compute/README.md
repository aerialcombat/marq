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
