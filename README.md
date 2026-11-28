# Moonmouth

The Moon lost its teeth. Deep Space Dental sent you to retrieve them. Collect 24 teeth across three increasingly hostile shifts in this orbital arcade game built with [Orb](https://github.com/waldrumpus/orb).

## Play locally

With Node.js 20.19+ on the 20.x line, or 22.12+:

```sh
npm ci
npm run dev
```

- **Steer** with the mouse, Left and Right, or A and D. On a touchscreen, drag around the Moon or use the arrow buttons.
- **Pulse** with Space or the on-screen Pulse button. A pulse pulls in nearby teeth, clears debris, and recharges in 2.7 seconds.
- **Pause** with Esc or the cockpit button.

Chain pickups to build a score multiplier. Each completed shift earns a time bonus and repairs one point of hull. Best score and sound preference are saved in the current browser.

`npm run build` typechecks and builds the self-contained site into `dist/`. Use `npm run preview` to test the production build locally.

## Deploy to GitHub Pages

In the GitHub repository, open **Settings → Pages** and select **GitHub Actions** as the publishing source under **Build and deployment**. Each push to `main` then builds and publishes the game. The deployment run in the **Actions** tab links to the published site.

## How it uses Orb

`Engine` drives the canvas and update loop. `Sprite` draws the Moon, `World` tracks teeth and debris, and `Timer` drives spawning, pulse recharge, and shift deadlines. The starfield, instruments, ships, and effects are drawn on canvas. Web Audio synthesizes the music and sound effects in real time.

<details>
<summary>Moon artwork and generation prompt</summary>

The Moon was generated with the built-in ImageGen tool.

> Game asset, single isolated creature, genuinely transparent alpha background. Create an original hand-painted arcade game key art and boss sprite: a giant floating spherical lavender moon made of craggy pumice, with a massive terrifyingly goofy crescent of an open mouth full of crooked long ivory fangs. EXACT composition: centered single front-facing near-circular moon disk filling 90% of a square, entire silhouette visible with comfortable margins. Face has two small off-center luminous acid-yellow crater eyes, furrowed rock eyebrows, a comically huge jagged mouth like a black cavern with a deep purplish-magenta glowing interior, irregular curved fangs along upper and lower lip, several visible empty tooth sockets. Color palette: rich deep aubergine shadows, vibrant stippled violet and periwinkle rock, hard silver-lavender lunar light from upper left, selective acid chartreuse eyes, slightly warm ivory teeth. Style: virtuoso lithographic grain, stipple and pointillist airbrush, tactile printed 1990s underground sci-fi arcade cabinet poster illustration, sharp details and a strong friendly-monster silhouette. Big legible features and dramatic graphic tonal contrast, artfully weird and ominous. Crisp fully isolated silhouette, internal highlights only. No text, no surrounding stars, no debris, no ring, no border, no surface behind, no drop shadow, no cast glow off the object, no other objects.

</details>
