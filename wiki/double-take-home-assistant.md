# Who was recognised last (Home Assistant)

Shows the last faces recognised by Double Take in Home Assistant. For how the
whole camera stack works, see [wiki.md](wiki.md).

## Why a package

Double Take's own Home Assistant sensors expire after 10 minutes. The package
[home-assistant-double-take.yaml](home-assistant-double-take.yaml) listens to
Double Take's retained MQTT state topics and keeps the result.

| Entity | Shows |
| --- | --- |
| `sensor.double_take_last_person` | Name, with camera, confidence, time and the last 10 recognitions |
| `image.double_take_last_face` | Picture of that face, with a box around it |
| `sensor.double_take_people` | For each person, the time, camera, confidence and picture of their last recognition (**By person** card) |
| `sensor.double_take_last_unknown` | When an unknown face was last seen, and on which camera |
| `image.double_take_last_unknown_face` | Picture of the unknown face |

## Before you start

- Home Assistant has the **MQTT** integration, using broker `192.168.1.105`.
- At least one person is trained (see [Train CompreFace](wiki.md#2-train-compreface)).
- Home Assistant can reach `http://192.168.1.35:3020`.

## Install

1. Copy `home-assistant-double-take.yaml` to `/config/packages/double_take.yaml`
   on Home Assistant (for example with the File editor or Samba add-on).
2. In `/config/configuration.yaml`, add the last line below. If you already have
   a `homeassistant:` section, add the line to it instead of creating another.

   ```yaml
   homeassistant:
     packages: !include_dir_named packages
   ```

3. Check the configuration under **Developer tools > YAML**, then restart Home
   Assistant.
4. Add the dashboard: paste
   [home-assistant-dashboard.yaml](home-assistant-dashboard.yaml) in its raw
   configuration editor, and open the **People** view.

The last recognition appears as soon as Home Assistant restarts, if the broker
still holds one. Otherwise the entities stay empty until a trained face is
recognised; `unknown` faces only fill the two "unknown" entities.

## Notification

Sends a message each time someone is recognised. Replace the notify service with
your phone's.

```yaml
alias: Tell me who was seen
triggers:
  - trigger: state
    entity_id: sensor.double_take_last_person
    attribute: seen_at
actions:
  - action: notify.mobile_app_your_phone
    data:
      message: >-
        {{ states('sensor.double_take_last_person') }} seen on
        {{ state_attr('sensor.double_take_last_person', 'camera') }}
      data:
        image: /api/image_proxy/image.double_take_last_face
```

## Test without a camera

In **Developer tools > Actions**, run:

```yaml
action: mqtt.publish
data:
  topic: homeassistant/sensor/double-take/test/state
  payload: >-
    {"id":"test","camera":"dome01","timestamp":"{{ now().isoformat() }}",
     "match":{"name":"test","confidence":99,"filename":"none.jpg"}}
```

The sensor should show `test`. The picture stays broken because the file does
not exist, and `test` stays in the history until ten real recognitions replace
it.

## If it does not work

| Problem | Check |
| --- | --- |
| Entities missing | The `packages` line, the file location, and the Home Assistant log |
| Sensor stays `unknown` | **MQTT > Configure > Listen to a topic**: `homeassistant/sensor/double-take/#` while you walk past a camera |
| No MQTT message | Double Take's **Matches** page: is the face matched at all? |
| Name but no picture | Home Assistant cannot reach port 3020 |
| No picture in **By person** | Your browser cannot reach port 3020, or blocks `http` pictures because Home Assistant is opened over `https` |

If the server's address changes, update the two image URLs in the package and the
one in the dashboard.
