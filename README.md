# ATT&CK in 3D

An interactive 3D map of the three MITRE ATT&CK matrices: Enterprise, Mobile (Android and iOS) and ICS.

Every technique is a tower whose height shows how often attackers are recorded using it. Turn and zoom the scene, tap a tower for details, pick a tool, malware family, group or defence to light up its techniques, or follow a real campaign step by step.

## Run it

It is a static page with no build step. Open `index.html` in a browser, or serve the folder:

```
python3 -m http.server
```

then visit http://localhost:8000.

## Files

- `index.html`, `style.css`, `app.js`: the page
- `data/`: ATT&CK techniques, tactics, software, groups, campaigns, defences and examples
- `vendor/`: three.js and OrbitControls

## Data

Technique, group, software and campaign data comes from MITRE ATT&CK®. ATT&CK is a registered trademark of The MITRE Corporation; see the [ATT&CK terms of use](https://github.com/mitre-attack/attack-stix-data/blob/master/LICENSE.txt).
