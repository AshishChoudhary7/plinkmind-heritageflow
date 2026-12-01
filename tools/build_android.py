"""Build the Plinkmind Android app (sideload APK) without Android Studio.

Needs Java 17 and the Android SDK (platform 35 + build-tools 35). It looks for them in JAVA_HOME / ANDROID_HOME,
then in the usual install places (C:\\Android, Microsoft OpenJDK). Output: android/dist/Plinkmind.apk

    .venv\\Scripts\\python.exe tools\\build_android.py            build the APK
    .venv\\Scripts\\python.exe tools\\build_android.py --install  also install it on a phone plugged in by USB

The AR pages are copied from web/ into the app, so after changing them, build again.
"""
import argparse
import glob
import os
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / "android" / "app" / "src" / "main"
BUILD = ROOT / "android" / "build"
DIST = ROOT / "android" / "dist"
KEYSTORE = ROOT / "android" / "demo-signing.jks"
KEY_PASS = "plinkmind-demo"          # demo signing key for sideloading only, not for a store release
VERSION_CODE, VERSION_NAME = 7, "1.6"
MIN_SDK, TARGET_SDK = 24, 35

# files the built-in pages need, as "path inside the app" -> "path in this project"
WEB_FILES = {
    "visitor/ar/card.html": "web/visitor/ar/card.html",
    "visitor/ar/ar.js": "web/visitor/ar/ar.js",
    "visitor/ar/model.js": "web/visitor/ar/model.js",
    "visitor/ar/card.mind": "web/visitor/ar/card.mind",
    "visitor/ar/card.png": "web/visitor/ar/card.png",
    "visitor/ar/nav.html": "web/visitor/ar/nav.html",
    "visitor/ar/demo.html": "web/visitor/ar/demo.html",
    "visitor/ar/castle.html": "web/visitor/ar/castle.html",
    "visitor/ar/glb.js": "web/visitor/ar/glb.js",
    "static/shared/models/castle_chinchilla.glb": "web/shared/models/castle_chinchilla.glb",
    "static/shared/video/ar_restoration_jaipur.mp4": "web/shared/video/ar_restoration_jaipur.mp4",
    "app/icon.svg": "web/visitor/icon.svg",
    "static/shared/vendor/three.module.js": "web/shared/vendor/three.module.js",
    "static/shared/vendor/CSS3DRenderer.js": "web/shared/vendor/CSS3DRenderer.js",
    "static/shared/vendor/jsqr/jsQR.js": "web/shared/vendor/jsqr/jsQR.js",
    "static/shared/vendor/jsqr/LICENSE.txt": "web/shared/vendor/jsqr/LICENSE.txt",
}


def find_sdk():
    for c in [os.environ.get("ANDROID_HOME"), os.environ.get("ANDROID_SDK_ROOT"), r"C:\Android",
              str(Path.home() / "AppData/Local/Android/Sdk")]:
        if c and (Path(c) / "platforms" / f"android-{TARGET_SDK}" / "android.jar").exists():
            return Path(c)
    sys.exit(f"Android SDK with platform {TARGET_SDK} not found. Set ANDROID_HOME.")


def find_jdk():
    cands = [os.environ.get("JAVA_HOME")] + sorted(glob.glob(r"C:\Program Files\Microsoft\jdk-17*"), reverse=True) \
        + sorted(glob.glob(r"C:\Program Files\Eclipse Adoptium\jdk-17*"), reverse=True)
    for c in cands:
        if c and (Path(c) / "bin" / "javac.exe").exists() or c and (Path(c) / "bin" / "javac").exists():
            return Path(c)
    sys.exit("Java 17 (JDK) not found. Set JAVA_HOME.")


def run(cmd, env=None):
    r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, env=env, shell=False)
    if r.returncode != 0:
        print(r.stdout, r.stderr)
        sys.exit(f"failed: {Path(str(cmd[0])).name}")
    return r.stdout


def copy_web():
    """Put the built-in pages into the app's assets (web/...)."""
    out = APP / "assets" / "web"
    if out.exists():
        shutil.rmtree(out)
    shutil.copytree(APP / "appweb", out)
    for dest, src in WEB_FILES.items():
        (out / dest).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / src, out / dest)
    shutil.copytree(ROOT / "web/shared/vendor/mindar", out / "static/shared/vendor/mindar")
    n = sum(1 for _ in out.rglob("*") if _.is_file())
    print(f"  built-in pages: {n} files")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--install", action="store_true", help="install on a phone connected by USB (adb)")
    args = ap.parse_args()

    sdk, jdk = find_sdk(), find_jdk()
    bt = sorted((sdk / "build-tools").iterdir())[-1]
    android_jar = sdk / "platforms" / f"android-{TARGET_SDK}" / "android.jar"
    ext = ".bat" if os.name == "nt" else ""
    exe = ".exe" if os.name == "nt" else ""
    env = dict(os.environ, JAVA_HOME=str(jdk), PATH=str(jdk / "bin") + os.pathsep + os.environ["PATH"])
    print(f"SDK {sdk}  build-tools {bt.name}  JDK {jdk.name}")

    if BUILD.exists():
        shutil.rmtree(BUILD)
    for d in ("gen", "classes", "dex"):
        (BUILD / d).mkdir(parents=True)
    DIST.mkdir(parents=True, exist_ok=True)

    copy_web()

    print("  resources")
    run([bt / f"aapt2{exe}", "compile", "--dir", APP / "res", "-o", BUILD / "res.zip"])
    run([bt / f"aapt2{exe}", "link", "-o", BUILD / "base.apk", "-I", android_jar,
         "--manifest", APP / "AndroidManifest.xml", "-A", APP / "assets", "-R", BUILD / "res.zip",
         "--java", BUILD / "gen", "--auto-add-overlay",
         "--min-sdk-version", MIN_SDK, "--target-sdk-version", TARGET_SDK,
         "--version-code", VERSION_CODE, "--version-name", VERSION_NAME])

    print("  code")
    sources = [str(p) for p in (APP / "java").rglob("*.java")] + [str(p) for p in (BUILD / "gen").rglob("*.java")]
    run([jdk / "bin" / f"javac{exe}", "-nowarn", "-Xlint:-options", "-source", "8", "-target", "8",
         "-bootclasspath", os.pathsep.join([str(android_jar), str(bt / "core-lambda-stubs.jar")]), "-encoding", "UTF-8", "-d", BUILD / "classes"] + sources, env)
    classes = [str(p) for p in (BUILD / "classes").rglob("*.class")]
    run([bt / f"d8{ext}", "--release", "--min-api", MIN_SDK, "--lib", android_jar,
         "--output", BUILD / "dex"] + classes, env)
    with zipfile.ZipFile(BUILD / "base.apk", "a", zipfile.ZIP_DEFLATED) as z:
        z.write(BUILD / "dex" / "classes.dex", "classes.dex")

    print("  sign")
    run([bt / f"zipalign{exe}", "-p", "-f", "4", BUILD / "base.apk", BUILD / "aligned.apk"])
    if not KEYSTORE.exists():
        run([jdk / "bin" / f"keytool{exe}", "-genkeypair", "-keystore", KEYSTORE, "-alias", "plinkmind",
             "-keyalg", "RSA", "-keysize", "2048", "-validity", "10000", "-storepass", KEY_PASS,
             "-keypass", KEY_PASS, "-dname", "CN=Plinkmind Demo, O=Plinkmind"], env)
    apk = DIST / "Plinkmind.apk"
    run([bt / f"apksigner{ext}", "sign", "--ks", KEYSTORE, "--ks-pass", f"pass:{KEY_PASS}",
         "--key-pass", f"pass:{KEY_PASS}", "--out", apk, BUILD / "aligned.apk"], env)
    run([bt / f"apksigner{ext}", "verify", apk], env)
    print(f"Built {apk.relative_to(ROOT)}  ({apk.stat().st_size / 1e6:.1f} MB)")

    if args.install:
        adb = sdk / "platform-tools" / f"adb{exe}"
        print(run([adb, "install", "-r", apk]).strip())


if __name__ == "__main__":
    main()
