# Plinkmind Android app

A small app around the visitor web app, for sideloading at demos.

- **Visitor guide** (map, ticket, crowd) loads live from the site server on the laptop, over the site Wi-Fi.
- **AR restoration** (`visitor/ar/card.html`, point the camera at the A4 site card) and **AR navigation**
  (`visitor/ar/nav.html`, live camera with a ground arrow that holds its real-world direction as you turn) are
  built into the app. They load from `https://appassets.androidplatform.net`, which counts as a secure address,
  so the camera works with no certificate and no Chrome flag.
- The app adds `PlinkmindApp/1.0` to its browser name; the visitor app uses that to show the live AR buttons
  instead of the "download the app" note.

## Build

```
.venv\Scripts\python.exe tools\build_android.py            # -> android\dist\Plinkmind.apk
.venv\Scripts\python.exe tools\build_android.py --install  # also installs on a phone plugged in by USB
```

Needs Java 17 and the Android SDK (platform 35, build-tools 35); on the build laptop these are in
`C:\Program Files\Microsoft\jdk-17...` and `C:\Android`. Rebuild after changing the AR pages in `web/`.

`demo-signing.jks` is a demo signing key (password in the build script) for sideloading only. Keep using the
same key so phones can update the app without uninstalling it; make a proper key before any store release.
