# Deploying the website (UAT and production)

Needs Docker with the Compose plugin. Deploy the backend first (`funova-backend/deploy/README.md`).

```bash
cd frontend-POS/deploy
mkdir -p env && cp env.example env/uat.env && nano env/uat.env    # once
./deploy.sh uat                                                    # every release
```

For production use `env/prod.env`, `PORT=3000` and `./deploy.sh prod`.

The API address is built into the website, so run `./deploy.sh` again after changing it.

The backend must allow this website: `WEB_URL` in the backend's `env/<name>.env` has to be exactly the address
people open the website at, then `./compose.sh <name> up -d` there.

## Without a domain yet (testing)

Keep both closed and use an SSH tunnel from your laptop:

```bash
ssh -L 3100:127.0.0.1:3100 -L 4100:127.0.0.1:4100 root@SERVER-IP
```

Website `env/uat.env`: `API_URL=http://localhost:4100`. Backend `env/uat.env`: `WEB_URL=http://localhost:3100`.
Then open http://localhost:3100.

## With a domain

On the server, in the **backend's** `deploy/edge/sites/`, add `web-uat.caddy`:

```
uat.yourdomain.com {
	encode zstd gzip
	reverse_proxy 127.0.0.1:3100
}
```

Point the domain's DNS A record to the server, then `cd ../ && docker compose up -d && docker compose restart`.
