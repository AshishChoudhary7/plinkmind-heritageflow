# HeritageFlow XR: Offline Demo

A working demo of HeritageFlow XR that runs entirely offline on one laptop: a local server, a visitor web app, a gate scanner app and a manager website. The site is a fictional fort (*DemoFort*).

Design: [docs/architecture.md](docs/architecture.md) · Demo plan: [../demo_plan_draft.md](../demo_plan_draft.md)

## First-time setup (Windows)

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python tools\make_certs.py
```

Install `certs\ca.crt` on each demo phone once:
Android → *Settings → Security → Encryption & credentials → Install a certificate → CA certificate*.

## Run

```powershell
.venv\Scripts\python tools\run_server.py
```

Connect the phones to the same Wi-Fi, then open:

- **Visitor app:** `https://<laptop-ip>:8443/visitor/`
- **Gate scanner:** `https://<laptop-ip>:8443/scanner/`
- **Manager website:** `https://<laptop-ip>:8443/manager/`

If the laptop's IP changes (e.g. a new access point), run `tools\make_certs.py --ip <new-ip>` again. The phones don't need the certificate reinstalled.

## Tests

```powershell
.venv\Scripts\python -m pytest server/tests -q
```
