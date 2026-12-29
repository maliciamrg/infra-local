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

Each non-Frigate project must first be prepared on Ubuntu with the required
private configuration and an explicit port, as described below. Dry-run checks
configuration but cannot prove ports, paths, images or integrations are usable.
The reusable
`ansible/playbooks/compose-project.yml` deploys one separately prepared project
on the `ubuntu` group. It does not copy files, manage secrets, or delete data.
It refuses to take over an existing same-named container from another project.
This also applies to explicitly named dependency containers such as
`paperless-db` and `paperless-redis`; it does not migrate existing volumes.

1. Select one directory under `docker/`, review its Compose file and upstream
   documentation, and copy `compose.yml` and `.env.example` to a **new**
   `/srv/<app>/` on Ubuntu. Do not overwrite any existing project, configuration
   or data. Create `.env` from the example there, restrict it to the operator
   (`chmod 600`), and fill in all required fields. Do not commit it.
2. Set exactly one `APP_PORT=<number>` from 1 to 65535. Check both
   `ss -ltn` and `docker ps` on Ubuntu for conflicts, including existing
   services. No host port is assigned automatically. Prepare required paths,
   permissions, credentials and integrations before continuing.
3. From the Ansible controller, substitute the selected app name below. Review
   the dry-run, then run the second command only after approval:

   ```sh
   ansible-playbook ansible/playbooks/compose-project.yml --limit ubuntu -e compose_app=jenkins --check
   ansible-playbook ansible/playbooks/compose-project.yml --limit ubuntu -e compose_app=jenkins
   ```

The check validates configuration and existing container ownership; it does not
pull images, check port conflicts, check mounts or prove application health.
The Docker engine must use local storage for database volumes, never SMB/CIFS.
Named volumes survive `down`; back them up and check available disk space.
For updates, back up data and configurations, review upstream migration notes,
then deliberately replace the staged Compose file and run the playbook again.
Image tags such as `latest` can change: review upstream versions before pulling.
To operate on one project on Ubuntu, use `cd /srv/<app>` followed by
`docker compose -p infra-<app> stop`, `start`, `restart`, `pull`, or
`down`. `down` removes containers and networks but retains named volumes;
never add `--volumes` unless data deletion is explicitly intended. Review any
local modifications before replacing files. The manager's Setup, Tests and
Dashboard show operator guidance and a read-only configuration/container check;
the check does not manage these projects.

### Application-specific preparation

- **Jenkins**: official `jenkins/jenkins` image, persistent Jenkins home. Complete
  the initial unlock and authentication setup; do not mount the Docker socket.
- **Dashy**: official image with persistent user data; configure access controls
  and dashboard links after starting.
- **Double Take**: community `skrashevich/double-take` fork. Configure
  authentication, MQTT, Frigate and a supported face detector separately. It
  stores sensitive face images; protect its storage and restrict network access.
  Its UI binds to Ubuntu loopback initially; use a secure SSH tunnel for setup,
  then review authentication and exposure before changing the binding.
- **Duplicati**: official image, initially without source or destination mounts.
  Add only approved backup paths after review, configure and test restores, and
  protect its configuration database and backup credentials.
- **Emby**: official image, initially without media mounts or GPU access. Add
  reviewed paths and permissions; bridge networking does not provide all DLNA
  discovery features.
- **Firefly III**: official application image with a local MariaDB volume.
  Set `APP_URL` to its actual Ubuntu URL; set distinct random `APP_KEY` and
  `STATIC_CRON_TOKEN`, each exactly 32 characters, and a strong `DB_PASSWORD`.
  Back up the database and application key together. Review
  [upstream installation](https://docs.firefly-iii.org/how-to/firefly-iii/installation/docker/).
- **Gatus**: set `GATUS_CONFIG_DIR` to an existing absolute Ubuntu directory
  containing an operator-reviewed `config.yaml`. Configure endpoints and storage
  according to [Gatus documentation](https://github.com/TwiN/gatus). The data
  volume is available at `/data`; persistence requires configuring a storage
  backend in Gatus.
- **Immich**: adapted from the v4.0.1 release configuration. Set an existing
  absolute `UPLOAD_LOCATION` and an alphanumeric database password. PostgreSQL
  is in a local named volume. Before upgrading, follow the
  [Immich upgrade guide](https://docs.immich.app/install/upgrading/) and back up
  both uploads and database; this project is not a substitute for backups.
- **Paperless AI**: `clusterzx/paperless-ai`; configure Paperless-ngx and the
  chosen AI provider in its setup wizard. Grant only the necessary token
  permissions and review document privacy before using a cloud provider.
- **Paperless-ngx**: select `paperless` independently from Paperless AI. Set
  `APP_PORT`, `PAPERLESS_URL` to the actual LAN URL, and unique secrets in
  `/srv/paperless/.env`. The PostgreSQL and Redis named volumes are local; the
  configured `/srv/paperless` directories contain documents and must be backed
  up. Do not copy over an existing installation or assume existing data is
  empty. The deployment refuses to adopt existing containers from a different
  project; migration requires a separate backup and review. For compatibility,
  the Compose file also accepts a legacy `PAPERLESS_PORT`, but the new playbook
  requires `APP_PORT`.
- **Thunderbird**: community LinuxServer desktop image. It uses HTTPS with a
  self-signed certificate and requires the configured basic-auth credentials.
  Its desktop includes a terminal with sudo inside the container: trusted LAN
  only, never expose directly to the Internet.
- **SickChill**: official image. Create `SICKCHILL_DATA_DIR` on Ubuntu and
  assign it to the chosen `PUID`/`PGID`. Media and downloads are not mounted
  by default; add only reviewed paths and configure authentication.
- **Transmission** and **NZBGet**: configure the required credentials and
  `PUID`/`PGID`. Their downloads use separate local named volumes. Transmission
  has no inbound peer port published by default; add reviewed TCP/UDP mappings
  if needed. Arrange shared download paths deliberately for other apps.
- **FileBot**: community `jlesage/filebot` image; a license may be required.
  The web desktop is powerful and initially has only its own storage volume.
  Its UI binds to Ubuntu loopback initially; use a secure SSH tunnel for setup
  and configure authentication before changing that binding.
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
