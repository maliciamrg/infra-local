Chaque sous-dossier contient un `compose.yml` indépendant et un `.env.example`.
Copie `.env.example` en `.env` avant le démarrage. Ne versionne jamais les `.env`.
Les chemins `/srv/...` sont locaux par défaut. N'utilise un chemin NAS qu'après
avoir monté le partage SMB sur Ubuntu et vérifié qu'il est accessible au démarrage.

## Optional independent projects

The original `deploy-apps.yml` and `site.yml` remain Frigate-specific. In the
manager, **2. Deploy applications** and **Run all steps** instead deploy the
checked projects; all are checked by default, including Frigate. Uncheck any
you do not want before confirming. Before deployment, the manager checks
Frigate's credentials when selected and validates the prepared Compose
configuration and named-container ownership of every other selected project.
It then deploys Frigate and the other selected projects in sequence. A runtime
failure can still leave earlier projects running; the process does not roll
back. Selected projects can recreate existing containers.

The repository is the source of each non-Frigate project: `docker/<app>/` must
contain `compose.yml` and a filled `.env`. Deployment copies both to
`/srv/<app>/` on Ubuntu (`.env` readable by the operator only). A server file
that differs is **replaced**, and the previous version is kept beside it as a
timestamped backup. Put existing server passwords (for example Paperless) in the
repository `.env` first: changing them does not update an existing database.

1. Create `docker/<app>/.env` from `.env.example` on the manager computer and
   fill in all required values. It contains secrets: do not commit it.
2. Choose a free host port (usually `APP_PORT`); check `ss -ltn` and
   `docker ps` on Ubuntu. No port is assigned automatically.
3. Deploy from the manager, or one project with Ansible:

   ```sh
   ansible-playbook ansible/playbooks/compose-project.yml --limit ubuntu -e compose_app=dashy --check
   ansible-playbook ansible/playbooks/compose-project.yml --limit ubuntu -e compose_app=dashy
   ```

## Adding an app, optional hooks, Frigate and Dashy

- Any `docker/<app>/compose.yml` is discovered automatically by the manager and
  Ansible; there is no app list to edit. A top-level `x-dashboard` block
  (`label`, `icon`, optional `protocol: https`) sets its Dashboard tile.
- Frigate is a normal optional app (project `infra-frigate`, `/srv/frigate`).
  Its extra work lives in `ansible/tasks/apps/frigate/pre.yml` (Vault
  credentials check, config seed, ONNX model build) and its `.env` is rendered
  from `ansible/templates/frigate.env.j2`. **Migration:** an old container
  named `frigate` from the previous playbook must be removed once
  (`docker rm -f frigate`); `/srv/frigate` data is kept.
- Frigate's SQLite database is in `/mnt/BigBoy/Database/frigate` (NFS),
  because file locks fail on the SMB-mounted `/srv` (`database is locked`).
  A config without a `database:` section gets one, with a backup.
- Duplicati's data is in `/mnt/BigBoy/Database/duplicati` (NFS), because it
  refuses the 0755 permissions forced by SMB. **Migration:** its pre hook stops
  the deployment until `/srv/duplicati/data` is copied there (the failure
  message gives the commands). Scheduled or overdue backups may run on restart.
- Paperless-AI's data is in `/mnt/BigBoy/Database/paperless-ai` for the same
  SMB locking reason as Frigate; its pre hook also requires copying
  `/srv/paperless-ai/data` first.
- Emby's config is in `/mnt/BigBoy/Database/emby`, owned by UID/GID 1000
  (`EMBY_UID`, `EMBY_GID`); its pre hook requires copying `/srv/emby/config`
  first.
- SickChill's data (container path `/data`) is in
  `/mnt/BigBoy/Database/sickchill`; it runs as root (`PUID=0`, `PGID=0`) to
  write to the SMB media folders. Its pre hook requires copying
  `/srv/sickchill/config` first.
- Transmission and NZBGet have no database, so their config stays in
  `/srv/<app>/config`; downloads are under `/mnt/BigBoy/Videoclub/00-Tmp` and
  they run as root. Empty login variables mean no login for Transmission and
  the `nzbget.conf` login for NZBGet.
- Thunderbird (`https://<server>:3011`, self-signed certificate) reads the mail
  archive in `/mnt/Ssd1to/Mail` as its Local Folders. The mount is writable, so
  deleting mail deletes it from the archive. Its profile is in
  `/mnt/BigBoy/Database/thunderbird`; the login is in the git-ignored
  `docker/thunderbird/.env`. Outlook `.pst` files cannot be opened.
- Face recognition: deploy `frigate` and `compreface` first, then
  `double-take`; `immich` is independent (photo library only, not cameras).
  See [how they work together](../wiki/wiki.md).
  1. Add `mqtt_user`, `mqtt_password` (and `mqtt_host`) to `local-secrets.yml`,
     then redeploy `frigate`; its pre hook enables MQTT.
  2. In CompreFace (`:8020`), sign up, create a Recognition service, put its API
     key in `compreface_api_key`, then deploy `double-take` (`:3020`). Its login
     is disabled (`auth: false`), so anyone on the LAN can open it. The CompreFace
     image runs on CPU.
  3. Home Assistant: add the Frigate integration (HACS) with
     `https://<server>:8971`; Double Take sensors appear through MQTT discovery;
     add the Immich integration with `http://<server>:2283` and an API key.
  Recognition uses Frigate's low-resolution detect stream, so faces must be
  close to the camera. Immich uploads go to `/mnt/DataSafe/Photo/immich-upload`,
  its database to `/mnt/BigBoy/Database/immich`. Immich does not support a database
  on a network share; `IGNORE_DATABASE_FSTYPE=true` bypasses its check, so enable
  Immich's database backups (they are written to the upload folder).
- Jenkins (`:8090`) comes with a `jenkins-worker` container (label `docker`,
  2 executors), registered by `worker.groovy`; the controller runs no builds.
  The worker uses the host Docker socket, so **anyone who can edit a job has
  root on the server**: keep it on the LAN with trusted users only. The home is
  in `/mnt/BigBoy/Database/jenkins`, workspaces in `/var/lib/jenkins-agent`. The
  first-login password is in `secrets/initialAdminPassword` in the home.
- Firefly III (`:8030`) keeps MariaDB in `/mnt/BigBoy/Database/firefly-iii`
  and uploads in a local named volume; its secrets are in the git-ignored
  `docker/firefly-iii/.env`.
- Paperless `.env` options: an empty `PAPERLESS_DBHOST=` uses the existing
  `db.sqlite3` in `PAPERLESS_DATA_DIR` instead of Postgres, and
  `USERMAP_UID=0` / `USERMAP_GID=0` run it as root to write to a root-owned SMB
  media share.
- Optional hooks: `ansible/tasks/apps/<app>/pre.yml` runs before the Compose
  files are copied and `post.yml` after `docker compose up`. An app without
  them is deployed by the common `compose-project-apply.yml` only. A
  `ansible/templates/<app>.env.j2` replaces the repository `.env`.
- Dashy's pre hook writes `conf.yml` (Dashy reads `conf.yml`, not `config.yml`)
  to `DASHY_CONFIG_DIR` (default `/srv/dashy/user-data`), listing TrueNAS,
  Ubuntu, Portainer, Ollama and every other app with a published port.
A dry-run validates the files in a temporary directory on Ubuntu, which it then
removes. The playbook refuses to take over an existing same-named container from
another project, including `paperless-db` and `paperless-redis`, and does not
migrate volumes. It does not
pull images, check port conflicts, check mounts or prove application health.
The Docker engine must use local storage for database volumes, never SMB/CIFS.
Named volumes survive `down`; back them up and check available disk space.
For updates, back up data and configurations, review upstream migration notes,
then change the repository project and run the deployment again.
Image tags such as `latest` can change: review upstream versions before pulling.
To operate on one project on Ubuntu, use `cd /srv/<app>` followed by
`docker compose -p infra-<app> stop`, `start`, `restart`, `pull`, or
`down`. `down` removes containers and networks but retains named volumes;
never add `--volumes` unless data deletion is explicitly intended. Review any
local modifications before replacing files. The manager's Setup, Tests and
Dashboard show operator guidance and a read-only configuration/container check;
the check does not manage these projects.

### Application-specific preparation

- **Dashy**: official image with persistent user data; configure access controls
  and dashboard links after starting.
- **Duplicati**: official image, initially without source or destination mounts.
  Add only approved backup paths after review, configure and test restores, and
  protect its configuration database and backup credentials.
- **Emby**: official image, initially without media mounts or GPU access. Add
  reviewed paths and permissions; bridge networking does not provide all DLNA
  discovery features.
- **Gatus**: its Ansible pre-deployment hook generates `/srv/gatus/config/config.yaml`
  from every published Compose app in `docker/*/compose.yml`, using each app's
  `x-dashboard` label, protocol and expected status codes. It skips Gatus itself,
  loopback-only ports and projects without a resolvable published port. HTTPS
  checks accept self-signed certificates, matching the existing LAN services.
  SQLite status history is stored in `/mnt/BigBoy/Database/gatus` (NFS), rather
  than the SMB-mounted `/srv/gatus/data`. The old database is left untouched
  and is not copied automatically; if the new directory is empty, history
  starts fresh. The database share must be mounted, and NFS locking must work.
  Redeploy Gatus after changing an app's port or dashboard metadata to regenerate
  the checks; see [Gatus documentation](https://github.com/TwiN/gatus) for
  additional options.
- **Paperless AI**: `clusterzx/paperless-ai`; configure Paperless-ngx and the
  chosen AI provider in its setup wizard. Grant only the necessary token
  permissions and review document privacy before using a cloud provider.
- **Paperless-ngx**: select `paperless` independently from Paperless AI. Set
  `APP_PORT`, `PAPERLESS_URL` to the actual LAN URL, and unique secrets in
  `docker/paperless/.env`. The PostgreSQL and Redis named volumes are local; the
  configured `/srv/paperless` directories contain documents and must be backed
  up. Do not copy over an existing installation or assume existing data is
  empty. The deployment refuses to adopt existing containers from a different
  project; migration requires a separate backup and review. The Compose file
  accepts `APP_PORT` or the legacy `PAPERLESS_PORT`.
- **SickChill**: official image. Create `SICKCHILL_DATA_DIR` on Ubuntu and
  assign it to the chosen `PUID`/`PGID`. Media and downloads are not mounted
  by default; add only reviewed paths and configure authentication.
- **FileBot**: `maliciamrg/filebot-node-479` image, published on host port
  5452. It mounts the Videoclub share; restrict it to the trusted LAN.
- **MQTT Explorer**: user-selected community
  `smeagolworms4/mqtt-explorer` image. Its latest image has not been updated in
  years; it is selected by default in the manager despite that risk. Uncheck it
  unless you accept the risk. It requires HTTP credentials here,
  but HTTP itself is unencrypted. Keep it on a trusted LAN, do not expose it
  to the Internet, and configure the MQTT broker separately.

These are starting configurations, not a guarantee of application health,
security, or compatibility with existing data. The user must provision media,
download and backup source mounts explicitly; none of them touches TrueNAS.

## Applications non disponibles

- **Watchtower** : le projet [containrrr/watchtower](https://github.com/containrrr/watchtower)
  est archivé et n'est plus maintenu. Aucune configuration de déploiement n'est fournie.
- **File Browser** : le projet [filebrowser/filebrowser](https://github.com/filebrowser/filebrowser)
  est archivé et ne reçoit plus de correctifs. Aucune configuration de déploiement
  n'est fournie.
