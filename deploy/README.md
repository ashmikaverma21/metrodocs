# Deploying MetroDocs on one AWS EC2 machine

The whole system runs on one Ubuntu machine with Docker Compose, exactly as on a laptop:
gateway, auth, document service, four workers, RabbitMQ and MinIO. MongoDB stays on Atlas.

```
Browser ──► :80  gateway container ──► auth / document services ──► RabbitMQ ──► workers
        └─► :9000 MinIO (signed links to original files)          MongoDB Atlas (cloud)
```

## 1. Launch the machine (AWS Console → EC2 → Launch instance)

| Setting | Value |
|---|---|
| Name | `metrodocs` |
| AMI | Ubuntu Server 24.04 LTS (x86_64) |
| Instance type | `t3.small` (2 GB RAM) |
| Key pair | Create new → `metrodocs-key`, type RSA, format `.pem` → keep the downloaded file |
| Network → Security group | Create: allow **SSH (22) from My IP**, **HTTP (80) from Anywhere**, **Custom TCP 9000 from Anywhere** |
| Storage | 20 GiB gp3 |
| Advanced details → User data | paste the whole of `deploy/ec2-setup.sh` |

Then **Elastic IPs → Allocate → Associate** it with the instance, so the address never changes.

## 2. Let the server reach MongoDB Atlas

Atlas → Network Access → Add IP Address → the Elastic IP (or `0.0.0.0/0`).

## 3. Log in to the server (from your Mac)

```bash
chmod 400 ~/Downloads/metrodocs-key.pem
ssh -i ~/Downloads/metrodocs-key.pem ubuntu@<ELASTIC_IP>
tail -n 5 /var/log/metrodocs-setup.log     # wait for "MetroDocs setup finished"
exit                                         # log in again so docker works without sudo
ssh -i ~/Downloads/metrodocs-key.pem ubuntu@<ELASTIC_IP>
docker --version && ls /opt/metrodocs
```

Private repo? Clone by hand with a GitHub token (Settings → Developer settings → fine-grained token, read-only on this repo):
`git clone https://<token>@github.com/ashmikaverma21/metrodocs.git /opt/metrodocs`

## 4. Add the secrets and start

```bash
cd /opt/metrodocs
cp deploy/env.production.example .env
openssl rand -hex 32      # run three times: JWT_SECRET, GATEWAY_SECRET, AWS_SECRET_ACCESS_KEY
nano .env                 # fill every <...>, save: Ctrl+O, Enter, Ctrl+X
bash deploy/update.sh     # first build takes 5–10 minutes
docker compose --profile app logs -f --tail 50
```

Open `http://<ELASTIC_IP>` and log in with a seeded user.

## Everyday commands (on the server, in /opt/metrodocs)

| Task | Command |
|---|---|
| Deploy the latest code from GitHub | `bash deploy/update.sh` |
| Logs | `docker compose --profile app logs -f --tail 50` |
| Status | `docker compose --profile app ps` |
| Stop everything | `docker compose --profile app down` |

Stopping the EC2 instance in the console stops the hourly cost (disk is still billed).
Containers start again by themselves when the instance starts (`restart: unless-stopped`).
