# ai-toys
Silly AI toys, made by AI

## Blabber Bot

Enter a topic and enable Chrome AI for a continuing on-device radio monologue.
Leave the topic blank for **Thoughts & Prayers**, the template-backed station
that broadcasts mock condolences for unimportant calamities.
The blank-topic station can start immediately with templates. Enable Chrome AI to use
the browser’s on-device Prompt API if available. Speech uses only explicitly
local English voices. Without one, the station still runs as text.

Each toy lives in its own directory at the repository root. To try it
locally, run `python3 -m http.server 8000` from the checkout and open
`http://localhost:8000/`. Run the logic regression with
`node --test test/radio.test.cjs`.

GitHub Pages publishes this repository from the root of `main`.
