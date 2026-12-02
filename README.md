# Charminar Kart: Old City Grand Prix

A Mario Kart-style racer through the streets of old Hyderabad, built with three.js.
Race three laps against Nawab Sahab, Biryani Bhai, Irani Chai and Auto Anna.

The circuit follows real Old City streets in their real order, traced from the
[Wikivoyage Old City map](https://commons.wikimedia.org/wiki/File:OldCity_Hyderabad.png):
Madina Circle → Patthergatti Road → Gulzar Houz (under the kaman) → through the Charminar →
Shah Ali Banda Road (Mecca Masjid) → Khilwat Road (Chowmahalla Palace) → Shah Gunj →
Mehboob Chowk (clock tower) → Hussaini Alam Road → Darul Shifa → High Court Road (by the Musi).
The curves are smoothed and the distances compressed. Laad Bazaar is visible through
Charminar's west arch. Shops along each street match what it's known for: pearls and bridal wear on
Patthergatti, bangles around Charminar, Irani chai cafés with tables out front, biryani and
haleem houses, bakeries, paan and attar.

## Play locally

The game is plain HTML and JavaScript with no build step, but browsers block the module
scripts when you open `index.html` straight from disk, so serve the folder:

```bash
python -m http.server 8000
```

Then open http://localhost:8000. (The VS Code "Live Server" extension works too.)
An internet connection is needed on first load, because three.js comes from a CDN.

## Controls

| Key | Action |
| --- | --- |
| ↑ / W | Accelerate |
| ↓ / S | Brake / reverse |
| ← → / A D | Steer |
| Space / Shift (hold while turning) | Drift: hold for a blue, then orange mini-turbo |
| R | Restart race |
| M | Mute |

**On a phone or tablet** (turn it sideways): slide your thumb on the left half of the screen
to steer. The kart accelerates by itself. Hold **DRIFT** while turning for a mini-turbo (the
button glows blue, then orange), hold **BRAKE** to slow down or reverse, and ↻ restarts.

Orange chevron pads on the road give a speed boost. The pavement slows you down, and
parked autos and the Charminar's pillars are solid.

## Files

- `src/main.js`: setup, race flow, AI, camera, main loop
- `src/track.js`: track layout, road meshes, start gantry, boost pads
- `src/oldcity.js`: the real-world data: route, street names, shop types, landmarks, river
- `src/city.js`: Charminar, shop-lined streets, side streets, river, autos, trees, kites
- `src/landmarks.js`: Mecca Masjid, Chowmahalla Palace, High Court, Ashurkhana, clock towers, masjids, kaman
- `src/kart.js`: kart model and handling (speed, drifting, walls, laps)
- `src/hud.js`, `src/sound.js`: HUD and synthesized sound

Add `?demo` to the URL to watch a race on autopilot. In the browser console,
`step(600)` fast-forwards 10 seconds of game time.

## Sharing

It's a static site, so it can go on GitHub Pages, itch.io (zip the folder as an HTML5 game)
or Netlify as is.
