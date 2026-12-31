# Cameras and face recognition

How Frigate, Double Take, CompreFace and Home Assistant work together.

## Who does what

| App | Role | Address |
| --- | --- | --- |
| Frigate | Reads the cameras, detects people, records | `https://192.168.1.35:8971` |
| Double Take | Takes Frigate's person events and asks who it is | `http://192.168.1.35:3020` |
| CompreFace | Recognises the face; stores the known people | `http://192.168.1.35:8020` |
| MQTT broker | Carries messages between the apps | `192.168.1.105:1883` |
| Home Assistant | Shows cameras and names, runs automations | your existing install |

## How the data flows

```mermaid
flowchart LR
    Cam[Cameras] -- RTSP --> F[Frigate]
    F -- "person event (frigate/events)" --> M[(MQTT broker)]
    M --> DT[Double Take]
    DT -- "fetches the image" --> F
    DT -- "who is this?" --> CF[CompreFace]
    CF -- "name + confidence" --> DT
    DT -- "match (double-take/...)" --> M
    M --> HA[Home Assistant]
    F -. "Frigate integration" .-> HA
```

1. A camera sends video to Frigate.
2. Frigate detects a person on the low-resolution stream and publishes an event
   to MQTT.
3. Double Take receives the event and fetches the image from Frigate.
4. Double Take sends the image to CompreFace, which answers with a name and a
   confidence score.
5. Double Take publishes the result to MQTT.
6. Home Assistant reads it and can act, for example tell you who is at the door.

## Cameras

`dome01`, `garage`, `reolink_doorbell_poe` and `tapo_tc71`. All detect people and
save snapshots. Frigate keeps the recordings with motion for 7 days.

## Setup

Status on 31 December 2026: CompreFace is connected to Double Take and one
person (`romain`) is trained. The `garage` camera shows no image.

### 1. Connect CompreFace (done; needed again after a reinstall)

1. Open `http://192.168.1.35:8020` and sign up.
2. Create an application, then a **Recognition** service in it.
3. Copy the API key into `compreface_api_key` in
   `ansible/group_vars/ubuntu-server/local-secrets.yml` (never commit it).
4. Redeploy `double-take` from the Home Lab Manager.

### 2. Train CompreFace

CompreFace does not learn a model: you give it example photos of each person, and
it compares new faces with them.

**Choose the photos**

- Start with 5 to 10 per person.
- One face per photo, sharp and not too small.
- Vary the angle, lighting, glasses and hats.
- Add some images taken by your own cameras; they help the most.

**What each part does**

| Part | Job |
| --- | --- |
| Frigate | Detects a person and takes the picture |
| Double Take | Sends it to CompreFace, shows matches, publishes names |
| CompreFace | Finds the face and decides who it is |

Double Take does not replace CompreFace: without it you get no names.

**Option A: from your camera images (recommended)**

1. Walk in front of a camera, facing it.
2. Open `http://192.168.1.35:3020` and go to **Train**. Add the person's name if
   it is not listed. Use lower-case names without spaces: the name is used in
   MQTT topics.
3. Go to **Matches**, tick clear images of that person (including ones marked
   `unknown`), choose the name and click **Train**.

Skip blurry or tiny faces (around 50 pixels wide is small) and images of
someone else.

**Option B: upload photos**

In **Train**, choose the name and upload the photos.

**Option C: directly in CompreFace**

Open `http://192.168.1.35:8020`, your application, the Recognition service, then
**Manage collection**. Add a subject (the name) and its photos.

**CompreFace and Double Take do not sync**

| Photo added in | Used for recognition | Visible in Double Take **Train** |
| --- | --- | --- |
| CompreFace | Yes | No |
| Double Take | Yes (sent to CompreFace) | Yes |

Prefer Double Take, so there is one place to manage photos and a copy of each.
Use exactly the same name in both.

A person added only in CompreFace is not listed in **Train**. Add the name
there, or create it on the server:

```bash
curl -X POST http://127.0.0.1:3020/api/filesystem/folders/<name>
```

The new name shows no photos; the CompreFace ones are still used.

> **Warning:** for such a person, do not use **Untrain** or **Retrain** in
> Double Take. It can delete all their faces in CompreFace, including those
> added there, and cannot restore them.

**Photos with several people**

Use one face per training photo; CompreFace normally rejects several. Crop to
one face, with a small margin, and upload it. A match image cannot be cropped in
Double Take: download it, crop it, upload it. In camera images, several people
can still be recognised at once.

**Check the result**

Walk in front of a camera and look at **Matches**. A face scoring under 40 % is
`unknown`: train that image under the right name, or add better photos. Remove
blurry or wrong training photos, as they make results worse.

### 3. Home Assistant

1. Add the **MQTT** integration with broker `192.168.1.105`.
2. Install the **Frigate** integration (HACS), URL `https://192.168.1.35:8971`,
   with your Frigate login, and turn SSL validation off (self-signed
   certificate). Do not use port 5000: it has no authentication and is not
   published.
3. Double Take sensors should appear through MQTT discovery after the first
   match.

A ready-made camera dashboard is in
[home-assistant-dashboard.yaml](home-assistant-dashboard.yaml). To see who was
recognised last (name, face and history), also install the package
[home-assistant-double-take.yaml](home-assistant-double-take.yaml): see
[Who was recognised last](double-take-home-assistant.md).

Example automation (replace the name and the notify service):

```yaml
alias: Someone known at the door
triggers:
  - trigger: mqtt
    topic: double-take/matches/alice
actions:
  - action: notify.mobile_app_your_phone
    data:
      message: Alice has been seen by a camera.
```

## If it does not work

| Problem | Check |
| --- | --- |
| No events in Double Take | `docker logs double-take` should show `MQTT: connected` |
| Events but no names | API key set, and people trained |
| Faces never matched | The person must be close to the camera and facing it |
| Nothing in Home Assistant | It must use the same MQTT broker |

## Good to know

- Double Take has **no login**. Keep ports 3020 and 8020 off the internet.
- CompreFace runs on the CPU.

## Photos

Immich (`http://192.168.1.35:2283`) is a separate photo library. Its face
recognition works only on your photos and shares nothing with the cameras. Home
Assistant has an optional Immich integration (it needs an Immich API key). Its
database is on the NAS, which Immich does not support, so turn on its database
backups.
