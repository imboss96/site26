# Deploy Trainluna to Ubuntu with Nginx and systemd

This deployment runs the React frontend as static files in `/opt/trainluna/dist`, and runs the Express API on `127.0.0.1:3003`. Nginx serves the frontend and proxies API, payment callbacks, sitemap, and public service-page requests to Express. The Nginx site also serves a Trainluna-specific `robots.txt`. The example uses `trainluna.com` and `www.trainluna.com`.

Use a separate Nginx site and systemd service for Trainluna; do not replace configuration for your existing sites. Do not send SSH keys, passwords, Supabase service-role keys, payment credentials, or callback tokens in chat or commit them to Git.

## 1. Check DNS and VPS requirements

- Point the `@` (apex) record for `trainluna.com` to the VPS IPv4 address. If you publish an AAAA record, it must point to this VPS too.
- Point `www` to the same VPS, usually with a CNAME to `trainluna.com` or an A record to the same IPv4 address. Both names are included in the Nginx and TLS examples.
- Use Ubuntu with Nginx, Git, and Node.js 22 LTS installed. Vite 8 requires a current Node version; confirm `node --version` is at least 22.
- Keep ports 3000 and 3003 private. The public web ports are 80 and 443; the Node API binds only to localhost.

## 2. Create the app account and deploy the repository

Review current site configuration before adding the new virtual host:

```bash
sudo nginx -T | grep -n "server_name"
```

Create a dedicated unprivileged user and app directory, then clone the repository using your normal Git access or a read-only deploy key:

```bash
sudo useradd --system --create-home --home-dir /opt/trainluna --shell /usr/sbin/nologin trainluna
sudo install -d -o trainluna -g www-data /opt/trainluna
sudo -u trainluna git clone <repository-clone-url> /opt/trainluna
```

If the directory already contains a checkout, do not clone over it; update that checkout instead. Ensure the repo is readable by the service user and Nginx can read the built files:

```bash
sudo chown -R trainluna:www-data /opt/trainluna
sudo chmod -R g+rX /opt/trainluna
```

## 3. Configure frontend and backend settings

Create `/opt/trainluna/.env.production` on the VPS. Vite reads this file when `npm run build` runs:

```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<supabase-public-anon-key>
VITE_APP_URL=https://trainluna.com
VITE_EMAIL_BACKEND_URL=https://trainluna.com/api/project-email
VITE_CLOUDINARY_CLOUD_NAME=<cloudinary-cloud-name>
VITE_CLOUDINARY_UPLOAD_PRESET=<unsigned-upload-preset>
```

The Supabase anon key and Cloudinary upload preset are browser-visible configuration, not secrets. Never put a Supabase service-role key, TinyPesa API key, or payment callback token in a `VITE_` variable.

Create `/etc/trainluna.env` for server-only settings and protect it:

```env
APP_URL=https://trainluna.com
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=<supabase-public-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<supabase-service-role-key>
CORS_ORIGINS=https://trainluna.com,https://www.trainluna.com
# Optional: required only when enabling Luna Points USDT checkout.
NOWPAYMENTS_API_KEY=<nowpayments-api-key>
NOWPAYMENTS_IPN_SECRET=<nowpayments-ipn-secret>
NOWPAYMENTS_PAYOUT_CURRENCY=<primary-balance-currency>
NOWPAYMENTS_IPN_CALLBACK_URL=https://trainluna.com/api/nowpayments/luna-points/ipn
# PayPal checkout and payout credentials. Use the same app credentials for both.
PAYPAL_CLIENT_ID=<paypal-client-id>
PAYPAL_CLIENT_SECRET=<paypal-client-secret>
PAYPAL_ENV=sandbox
```

Add the email-provider variables required by your chosen mail provider. Add TinyPesa fallback credentials only if they are not already saved in the platform's encrypted TinyPesa settings. PayPal checkout uses `PAYPAL_ENV=sandbox` for testing; switch it to `live` only after configuring live PayPal app credentials. Keep all server-only values out of the frontend environment file.

Set ownership and restrictive permissions on the backend environment file:

```bash
sudo chown root:trainluna /etc/trainluna.env
sudo chmod 640 /etc/trainluna.env
```

Add `https://trainluna.com/**` and `https://www.trainluna.com/**` to the Supabase Auth allowed redirect URLs, and set the production Site URL to `https://trainluna.com`.

## 4. Build and install the API service

Install dependencies and build the frontend as the app user:

```bash
cd /opt/trainluna
sudo -u trainluna npm ci
sudo -u trainluna npm run build
```

Install the included service definition. If Node is installed outside `/usr/bin/node`, change `ExecStart` in the service file to the actual absolute path returned by `command -v node`.

```bash
sudo cp /opt/trainluna/deploy/systemd/trainluna.service /etc/systemd/system/trainluna.service
sudo systemctl daemon-reload
sudo systemctl enable --now trainluna
sudo systemctl status trainluna --no-pager
```

The API health check should answer locally before configuring Nginx:

```bash
curl http://127.0.0.1:3003/health
```

## 5. Add the Nginx site and enable HTTPS

Check that no existing site already claims `trainluna.com` or `www.trainluna.com`. Then add only this new site file:

```bash
sudo cp /opt/trainluna/deploy/nginx/trainluna.com.conf /etc/nginx/sites-available/trainluna.com
sudo ln -s /etc/nginx/sites-available/trainluna.com /etc/nginx/sites-enabled/trainluna.com
sudo nginx -t
sudo systemctl reload nginx
```

The supplied Nginx file initially serves HTTP so Certbot can obtain a certificate. After confirming both DNS names reach this VPS, install/use Certbot's Nginx plugin and request the certificate:

```bash
sudo certbot --nginx -d trainluna.com -d www.trainluna.com
```

Do not open port 3003 in the firewall. Allow inbound SSH, HTTP, and HTTPS only as appropriate for your existing firewall policy.

## 6. Supabase and payment callbacks

Apply all not-yet-applied Supabase migrations in filename order, including the Luna Points receipt-reconciliation, crypto-payment, and PayPal checkout migrations if Luna Points is enabled. Do not rerun migrations already applied.

Set TinyPesa's unified callback URL to:

```text
https://trainluna.com/api/tinypesa/webhook?token=<URL-encoded-callback-token>
```

The callback token must match the value saved in Marketplace Settings or configured in the backend environment. Set `MPESA_CALLBACK_BASE_URL=https://trainluna.com` if Safaricom B2C payouts/refunds are enabled. Verify TinyPesa credentials and test a small transaction to a phone you control before enabling production payments.

To enable USDT payments, configure the NOWPayments API key, IPN secret, payout currency, and HTTPS callback URL in `/etc/trainluna.env`. The payout currency must match the primary balance configured in NOWPayments. Set the IPN callback URL to `https://trainluna.com/api/nowpayments/luna-points/ipn` in the provider dashboard, enable the USDT networks you intend to accept, and restart the service. The app only offers networks enabled for the merchant account and whose provider minimum fits the selected package. Keep these values server-only; never add them to a `VITE_` variable or commit real credentials.

To enable PayPal Luna Points checkout, create a PayPal app and configure its client ID and secret in `/etc/trainluna.env`. Keep `PAYPAL_ENV=sandbox` while testing with PayPal sandbox buyer and merchant accounts; change it to `live` and use live app credentials only when ready for real payments. The backend creates and captures PayPal orders and credits points only after verifying the completed USD capture. No PayPal secret belongs in frontend configuration.

## 7. Verify and update

Check the app, backend, and sitemap:

```bash
curl -I https://trainluna.com/
curl https://trainluna.com/health
curl -I https://trainluna.com/sitemap.xml
sudo journalctl -u trainluna -n 100 --no-pager
```

For future releases, pull the intended commit, install dependencies, rebuild, and restart the API:

```bash
cd /opt/trainluna
sudo -u trainluna git pull
sudo -u trainluna npm ci
sudo -u trainluna npm run build
sudo systemctl restart trainluna
```

Nginx serves the new `dist` files directly; no change to the other sites' Nginx files is needed for routine releases.
