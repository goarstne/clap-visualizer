# ISF shaders

Every `*.fs` file in this folder that `tools/isfindex.py` accepts shows up as a visual named `◆ ISF · <file name>` next to the built-in shaders and MilkDrop presets (deck browser, Auto pools, favourites).

[ISF](https://isf.video) is the Interactive Shader Format: a GLSL fragment shader with a JSON header. What is supported:

- generators with several passes and render targets (persistent ones too), `float`, `long`, `bool`, `event`, `color`, `point2D`, `audio` and `audioFFT` inputs
- inputs keep their `DEFAULT` value; `TIME` runs with the speed fader and jumps on every kick
- not supported and left out by the indexer: image filters and anything with an `image` input

Add more:

```bash
make isf ISF_DIR=/path/to/folder/with/fs/files   # copies the files here and rebuilds index.json
```

A file that fails to compile shows black and writes the reason to the browser console.

Check the licence of every shader you add. Shaders in this folder keep their own notices in the file header; see the credits in the main README.
