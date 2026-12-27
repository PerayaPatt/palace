# Palace Rotunda

![The 3D model: a domed rotunda with red columns and a curved colonnade beside a lagoon](screenshot.jpg)

A domed rotunda and its colonnade beside a lagoon, after the Palace of Fine Arts in San Francisco. I built the model in Blender and put it on the web with Three.js, just for fun.

**[Open the page](https://perayapatt.github.io/palace/)**

## What you can do

- See the building from the lagoon or from above
- Walk inside, with a small map that shows where you are
- Move the slider to change the time of day, from 5 am to 10 pm
- Install the page as an app from your browser (it still needs internet)

## Controls

| | Computer | Phone or tablet |
|---|---|---|
| Look around | Drag | Drag |
| Zoom | Scroll | Pinch |
| Walk | W A S D or arrow keys | On-screen pad |

## Run it on your computer

You need Python, or any other simple web server. In the folder with `index.html`, run:

```
python -m http.server
```

Then open http://localhost:8000. Opening `index.html` by double-click does not work, because browsers block pages from loading other files that way.

## Files

| File | What it is |
|---|---|
| `index.html` | The page, its styles and buttons |
| `app.js` | The 3D scene: light, water, views and walking |
| `palace.json` | The 3D model, exported from Blender and compressed |
| `walkmap.json` | Where a visitor can walk |
| `manifest.webmanifest`, `icons/` | Name and icons for the installed app |
| `screenshot.jpg` | The picture at the top of this page |

## Made with

[Blender](https://www.blender.org/), [Three.js](https://threejs.org/) and [meshoptimizer](https://github.com/zeux/meshoptimizer)
