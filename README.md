# ATT&CK in 3D

An interactive 3D map of the three MITRE ATT&CK matrices: Enterprise, Mobile (Android and iOS) and ICS.

Every technique is a tower whose height shows how often attackers are recorded using it. Turn and zoom the scene, tap a tower for details, pick a tool, malware family, group or defence to light up its techniques, or follow a real campaign step by step.

## Installation

There is nothing to build or install. It is a plain static web page, so you only need a web browser. Git and Python are optional.

### 1. Get the files

With Git:

```
git clone https://github.com/ghoshellx/attack-in-3d.git
cd attack-in-3d
```

Or, on the repo page, press **Code** then **Download ZIP**, and unzip it.

### 2. Open the page

**Easiest:** double-click `index.html`. It opens in your browser and works offline, apart from the web fonts.

**With a local server (recommended):** in the `attack-in-3d` folder, run one of these:

```
python3 -m http.server 8000
```

```
npx serve .
```

Then open http://localhost:8000 (or the address `npx serve` prints) in your browser.

### 3. Put it online (optional)

Any static host works. On GitHub: once the repo is public, go to **Settings** then **Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save. The page then appears at `https://ghoshellx.github.io/attack-in-3d/`.

### Requirements

- A modern browser with WebGL (recent Chrome, Edge, Firefox or Safari)
- Internet only for the Google Fonts; everything else, including three.js, is in the repo

## Files

- `index.html`, `style.css`, `app.js`: the page
- `data/`: ATT&CK techniques, tactics, software, groups, campaigns, defences and examples
- `vendor/`: three.js and OrbitControls

## Data

Technique, group, software and campaign data comes from MITRE ATT&CK®. ATT&CK is a registered trademark of The MITRE Corporation; see the [ATT&CK terms of use](https://github.com/mitre-attack/attack-stix-data/blob/master/LICENSE.txt).
