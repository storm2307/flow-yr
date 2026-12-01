"""Build the Firefox version of Flow Pilot from the Chrome source (single code base).
Source : C:\\IA\\extensions\\flow-pilot          (Chrome / Edge / Brave, side panel)
Output : C:\\IA\\extensions\\flow-pilot-firefox  (Firefox, sidebar) + flow-pilot-firefox.zip
Run again after every change to the source:  python C:\\IA\\extensions\\build_firefox.py"""
import json, os, shutil, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "flow-pilot")
OUT = os.path.join(HERE, "flow-pilot-firefox")

if os.path.isdir(OUT):
    shutil.rmtree(OUT)
shutil.copytree(SRC, OUT)

with open(os.path.join(SRC, "manifest.json"), encoding="utf-8") as f:
    m = json.load(f)

m["permissions"] = [p for p in m["permissions"] if p != "sidePanel"]
m.pop("side_panel", None)
m["background"] = {"scripts": ["background.js"]}
m["sidebar_action"] = {
    "default_panel": "sidepanel.html",
    "default_title": "Flow YR",
    "default_icon": m["action"]["default_icon"],
    "open_at_install": False,
}
m["browser_specific_settings"] = {"gecko": {"id": "flow-yr-perso@yr-digital-strategie.local", "strict_min_version": "128.0",
                                            "data_collection_permissions": {"required": ["none"]}}}

with open(os.path.join(OUT, "manifest.json"), "w", encoding="utf-8") as f:
    json.dump(m, f, ensure_ascii=False, indent=2)

zpath = os.path.join(HERE, "flow-yr-firefox.zip")
with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
    for root, _, files in os.walk(OUT):
        for fn in files:
            full = os.path.join(root, fn)
            z.write(full, os.path.relpath(full, OUT).replace(os.sep, "/"))
print("OK", OUT, zpath, m["version"])
