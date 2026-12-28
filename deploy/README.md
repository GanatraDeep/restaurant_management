# Deploying Rasoi OS (letssizzleit.cloud)

Rasoi OS runs on **its own Hostinger VPS** and shares nothing with F Cartel:

| | F Cartel | Rasoi OS |
|---|---|---|
| Code | `master` branch | `rasoios` branch |
| Images | `fcartel-backend`, `fcartel-web` | `rasoios-backend`, `rasoios-web` |
| Built by | push to `master` | push to `rasoios` (`.github/workflows/docker-publish.yml` on that branch) |
| Server | F Cartel's VPS | this VPS |
| Database, uploads | F Cartel's | its own (Docker volumes `rasoios_*`) |
| Secrets, logins | F Cartel's | generated fresh on this server |
| GitHub release secrets | `RELEASE_WEBHOOK_*` | `RASOIOS_RELEASE_WEBHOOK_*` |

```
Internet ──► nginx on this VPS (80/443, HTTPS by Let's Encrypt)
               └── letssizzleit.cloud ──► 127.0.0.1:3095 ──► rasoios-web
                                                              │
                                    rasoios-backend ◄─────────┘
                                      │        ▲
                           rasoios-postgres    │ swaps versions you approve
                                               rasoios-updater
```

Every push to `rasoios` builds a new version; nothing reaches the live site
until a super admin presses **Deploy** in **Admin console → Releases**.

## 1. Before you start

**Server.** hPanel → **VPS** → your KVM 1 → **OS & Panel** → **Operating
System**: plain **Ubuntu 24.04** (no control panel). If you change the OS it
wipes the server, so do it before anything else.

**Root password.** If the password was ever shared in a chat or email, change
it: hPanel → VPS → **Settings** → **Change root password**.

**DNS.** hPanel → **Domains** → `letssizzleit.cloud` → **DNS / Nameservers**
→ **DNS records**. Delete any existing `A` records for `@` and `www` (Hostinger
adds parking ones), then add:

| Type | Name | Points to | TTL |
|---|---|---|---|
| A | `@` | `201.58.251.213` | default |
| A | `www` | `201.58.251.213` | default |

Check from your PC after a few minutes: `nslookup letssizzleit.cloud` should
show `201.58.251.213`.

**The first image.** Once this change is on the `rasoios` branch, GitHub →
**Actions** → **Publish Rasoi OS images** runs (about 10–15 minutes). Open the
finished run: its summary shows the version to start with, e.g.
`RASOI_VERSION=sha-1a2b3c4`. To build again by hand: that workflow → **Run
workflow** → branch `rasoios`.

**A GitHub token** so the VPS can download the private repository and images:
GitHub → your avatar → **Settings** → **Developer settings** → **Personal
access tokens** → **Tokens (classic)** → **Generate new token (classic)**,
scopes **`repo`** and **`read:packages`**. Copy it. (Make a new one just for
this server; don't reuse F Cartel's.)

## 2. Install

SSH in from your PC (PowerShell): `ssh root@201.58.251.213`, or use hPanel →
VPS → **Browser terminal**. Then:

```bash
# Docker, and 2 GB of swap (KVM 1 has 4 GB of RAM)
curl -fsSL https://get.docker.com | sh
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab

# The code (rasoios branch only)
mkdir -p /opt/rasoios
git clone --branch rasoios --single-branch https://<YOUR_GITHUB_TOKEN>@github.com/GanatraDeep/restaurant_management.git /opt/rasoios/app
cd /opt/rasoios/app/deploy
./setup.sh
```

The first run creates `deploy/.env` with fresh secrets and stops. Open it
(`nano .env`) and fill in:

| Setting | Value |
|---|---|
| `RASOI_VERSION` | the tag from the Actions summary, e.g. `sha-1a2b3c4` |
| `REGISTRY_TOKEN` | the GitHub token from step 1 |
| `SUPER_ADMIN_EMAILS` | the email you'll sign up with to run the platform |
| `LETSENCRYPT_EMAIL` | where certificate expiry notices go |
| `RAZORPAY_*` | Rasoi OS's own Razorpay keys (can be added later) |

Save (Ctrl+O, Enter, Ctrl+X) and run it again:

```bash
./setup.sh
```

It starts Rasoi OS, installs nginx and certbot (it asks first), adds the site
for `letssizzleit.cloud` and `www.letssizzleit.cloud`, and gets the HTTPS
certificate. When it says **Done**, open <https://letssizzleit.cloud> and sign
up with the `SUPER_ADMIN_EMAILS` address — that account gets **Admin console**.

**Moving your local data.** Nothing is copied from your PC: the server starts
empty. If you want what's in your local Rasoi OS, ask for the copy steps
(a `pg_dump` of the local database and the uploads folder, restored here)
before you start using the live site.

## 3. Connect GitHub → Releases

So each new version shows up in **Admin console → Releases** by itself:
GitHub → repository **Settings** → **Secrets and variables** → **Actions** →
**New repository secret**, twice:

| Name | Value |
|---|---|
| `RASOIOS_RELEASE_WEBHOOK_URL` | `https://letssizzleit.cloud/api/v1/releases/announce` |
| `RASOIOS_RELEASE_WEBHOOK_SECRET` | the `RELEASE_WEBHOOK_SECRET` value from `deploy/.env` (`grep RELEASE_WEBHOOK_SECRET .env`) |

Don't touch the F Cartel secrets (`RELEASE_WEBHOOK_URL`,
`RELEASE_WEBHOOK_SECRET`); they keep pointing at F Cartel's server.

## 4. Razorpay webhook (when you add keys)

Razorpay Dashboard → **Webhooks** → URL
`https://letssizzleit.cloud/api/v1/billing/razorpay/webhook`, events
`payment.captured`, `order.paid`, `payment.failed`, and the secret you put in
`RAZORPAY_WEBHOOK_SECRET`. Then `./setup.sh --skip-nginx` to apply.

## Day to day

**Shipping a change:** push to `rasoios` → about 10–15 minutes later it is
under **Admin console → Releases → Waiting for your decision**. **Deploy to
production** switches over in under a minute; if the new version fails its
health checks, the previous one is restored automatically.

**Changes to this `deploy/` folder itself** aren't part of a release:

```bash
cd /opt/rasoios/app && git pull && cd deploy && ./setup.sh --skip-nginx
```

**Useful commands** (from `/opt/rasoios/app/deploy`):

```bash
docker compose -f docker-compose.prod.yml ps          # status
docker logs -f rasoios-backend                        # API logs
docker compose -f docker-compose.prod.yml restart web # restart one part
docker exec rasoios-postgres pg_dump -U rasoios rasoios | gzip > ~/rasoios-$(date +%F).sql.gz   # backup
```

## Troubleshooting

| Symptom | Fix |
|---|---|
| `pull access denied` / `unauthorized` | `REGISTRY_TOKEN` is wrong or lacks `read:packages`, or the `RASOI_VERSION` tag doesn't exist yet (check the Actions run). |
| `doesn't resolve yet` | The DNS records aren't live yet; wait a few minutes and run `./setup.sh` again. |
| certbot fails for `www` | The `www` A record is missing. Add it, or set `RASOI_WWW=no` in `.env`, then run `./setup.sh` again. |
| Site doesn't open at all | hPanel → VPS → **Security** → **Firewall**: allow TCP 22, 80 and 443 (or delete the firewall rules). |
| Releases says "The updater isn't answering" | `docker compose -f docker-compose.prod.yml up -d updater` |
| Login redirects in a loop | Open it over `https://letssizzleit.cloud` (not `www`, not `http`). |
