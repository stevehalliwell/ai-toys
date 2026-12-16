# ai-toys
Silly AI toys, made by AI

## Blabber Bot

**Thoughts & Prayers** broadcasts mock condolences for unimportant calamities.
Start opens the broadcast immediately with templates. Enable Chrome AI to use
the browser’s on-device Prompt API if available. Speech uses only explicitly
local English voices. Without one, the station still runs as text.

The published files are under `public/`, with each toy in its own directory.
To try it locally, run `python3 -m http.server --directory public 8000` and open
`http://localhost:8000/`. Run the logic regression with
`node --test test/radio.test.cjs`.

GitHub Pages uses the **GitHub Actions** publishing source. A push to `main`
publishes `public/`; the workflow adds `build.txt` with its Git revision so
the live deployment can be matched to the commit.
