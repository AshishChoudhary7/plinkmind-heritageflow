# Connecting hardware

The site server accepts counts and ticket scans from any device that can send JSON over HTTP(S). Equipment that speaks
something else (a camera's own API, MQTT, RS-485, dry contacts) needs a small bridge script that translates;
[`tools/device_client.py`](../tools/device_client.py) is a starting point that uses only standard Python.

No specific make has been chosen or tested yet. Everything here has been tested with emulated devices only.

| Kind | Examples | Sends |
|---|---|---|
| `occupancy` | Camera with people counting, LiDAR, thermal sensor | How many people are in the area now |
| `flow` | Door or line counter | How many went in and out since its last message |
| `gate` | Turnstile, fixed QR reader | Ticket QR codes; gets back open / don't open |

Phones running `/scanner/` still work as gate scanners and need no set-up. Signs and loudspeakers can read the public
`GET /api/crowd` (levels, advice, emergency message).

## 1. Register the device

On the server, in the app folder. It works while the server is running.

```powershell
.venv\Scripts\python tools\devices.py campus areas
```

```powershell
.venv\Scripts\python tools\devices.py campus add CAM-B1 occupancy --area B1 --label "North block camera"
```

```powershell
.venv\Scripts\python tools\devices.py campus add DOOR-1 flow --area B --label "RIC main door"
```

```powershell
.venv\Scripts\python tools\devices.py campus add TURNSTILE-1 gate --scanner SC1
```

- An **area** is a zone or a sub-zone (building). `areas` lists them.
- For a door between two areas, add `--other-area`: going in to one is going out of the other.
- The device's **key is printed once**. Put it on the device; the server keeps only a hash. `new-key`, `disable` and
  `enable` manage it later, and `list` shows every device.

## 2. Send data

The addresses below come after the site's own: `https://<server>:8080/campus/api/device/readings`. Every request carries `Authorization: Bearer <key>`. With the site's own certificate, the device must trust
`certs/ca.crt`.

### Counts: `POST /api/device/readings`

```json
{"readings": [{"message_id": "cam-000123", "at": "2027-01-10T11:32:05+05:30", "count": 42}]}
```

```json
{"readings": [{"message_id": "door-000981", "in": 3, "out": 1}]}
```

- `message_id`: unique for that device. **Use the same one when re-sending**, and nothing is counted twice.
- `at`: when it was measured. Leave it out to mean "now". Without a time zone it is read as site time. More than 2
  minutes in the future is refused, so keep device clocks set (NTP from the router or server).
- Up to 500 readings per request, so a device can save them during a network gap and send them later.
- Each reading gets its own result: `accepted`, `duplicate` or `rejected` with a reason. Don't re-send rejected ones.

Send every 2-10 seconds. If there is nothing to report, send `POST /api/device/heartbeat` at least every 30 seconds.

### Tickets: `POST /api/device/scan`

```json
{"direction": "entry", "qr": "HF1...."}
```

Open the barrier **only when the answer has `"open": true`**. `message` can go on the gate's display.

| Situation | Entry | Exit |
|---|---|---|
| Normal | Opens for a valid ticket | Opens for a ticket that is inside |
| Hold entry (control room) | Stays shut; the ticket isn't used up | Normal |
| Emergency (control room) | Stays shut | Always opens |

A gate that can check tickets by itself (Ed25519, key from `GET /api/public-key`) can work through a network failure and
upload afterwards with `POST /api/device/scans/batch`: `{"scans": [{"direction", "qr", "scanned_at"}]}`.

Every answer includes `emergency` and `entry_on_hold`, so a turnstile that sends heartbeats every few seconds can release
its arms as soon as the control room presses Emergency.

> **Fire safety:** barriers must also release through their own hard-wired fire-alarm input and on loss of power. Don't
> rely on this software or the network for that.

## 3. How counts are used

Sensor counts go into the same zone figures as everything else: map colours, alerts, visitor advice and the daily report.

- Several `occupancy` devices in one area are **added up**, so each must watch its own part.
- `occupancy` wins over `flow` in the same area.
- The higher of sensors and phones is used, and a zone is never below the total of its buildings.
- **When a sensor goes silent** (60 s) the control room gets an alert. Its last count is kept for 10 minutes and marked
  "may be too low", so a crowded zone doesn't turn green because a camera lost power. After that, phones are used.
- **Door counters drift.** They restart from zero every day and can't go below zero. After a head-count, correct one with:

```powershell
.venv\Scripts\python tools\devices.py campus set-count B 40
```

- "Visitors inside now" for the whole site still comes from ticket scans, not from sensors.

## 4. Bench test without hardware

Use a test database, because these counts are recorded as real. In one window:

```powershell
.venv\Scripts\python tools\run_server.py --http --port 8191 --site campus.json --db bench.db
```

In another, register a device in the same database, then put its key in `HF_DEVICE_KEY`:

```powershell
.venv\Scripts\python tools\devices.py campus --db data\bench.db add CAM-1 occupancy --area A
```

```powershell
.venv\Scripts\python tools\device_client.py http://127.0.0.1:8191 occupancy --low 200 --high 280
```

Open `http://127.0.0.1:8191/manager/`. Stop the client and the offline alert appears after about a minute.

## 5. Privacy

Devices send counts only. Don't connect anything that sends images, faces, number plates or phone identifiers. Cameras
must do their counting on the device or on a gateway at the site. Raw counts are deleted after 30 days.
