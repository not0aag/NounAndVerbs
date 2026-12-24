# Noun & Verbs Arena

An interactive Hindi grammar trainer for classifying words as nouns (संज्ञा) or verbs (क्रिया). This rebuild keeps the original **Learn Hindi Words** vocabulary, classroom photos, and sound effects, then turns the prototype into a TypeScript + Vite app with arcade modes, spaced repetition, and persistent progress.

![Home screen with mode cards and daily progress](docs/screenshot-home.png)

![Classic quiz feedback after answering a Hindi word](docs/screenshot-play.png)

## Modes

| Mode | What it trains |
| --- | --- |
| Classic Quiz | Original 3-life run, hints, level-up every 5 correct answers |
| Arcade Run | Combos, shrinking timers, boss rounds |
| Time Attack | 60-second score chase |
| Endless Survival | One life, faster clock |
| 2-Player Duel | Local same-keyboard battle (A/D vs ←/→) |
| Daily Challenge | Date-seeded 10-word grid you can share |
| Learn Cards | Flashcards with pronunciation and examples |
| Review Deck | Leitner spaced repetition of missed words |

## Controls

- **N** / Left arrow / swipe left / Noun button → noun
- **V** / Right arrow / swipe right / Verb button → verb
- **H** → English hint
- **P** → pronounce with the Web Speech API (`hi-IN`)
- **Enter** → continue after feedback
- Duel: Player 1 **A/D**, Player 2 **←/→**

## Setup

```bash
npm install
npm start
```

`npm start` builds the app if needed and serves it at [http://localhost:3000](http://localhost:3000). The full catalog is available at `GET /api/words`.

For local development:

```bash
npm run dev
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |
| `npm test` | Vitest unit tests |
| `npm run build` | Production build |
| `npm start` | Serve the production build on port 3000 |

## Architecture

- `src/data/words.json` — 132 balanced words across 6 themed levels, including the original 38 classroom items
- `src/engine/` — scoring, combos, session rules, Leitner SRS, seeded daily RNG, versioned `localStorage`
- `src/ui/app.ts` — screens, keyboard/touch input, audio, accessibility live region
- `scripts/start.mjs` — static server plus `/api/words`
- `tests/` — catalog, scoring, sessions, SRS, and persistence

Progress (XP, streaks, high scores, achievements, review boxes) is stored under `nounAndVerbs.progress.v1` and can be exported from Settings.

## Credits

Original prototype: [not0aag/NounAndVerbs](https://github.com/not0aag/NounAndVerbs). Classroom photos and sound effects are preserved from that project and converted to WebP. Hindi glosses, transliteration, and example sentences were added for study.

## License

MIT
