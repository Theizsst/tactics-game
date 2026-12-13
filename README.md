# tactics-game

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Theizsst/tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Theizsst/tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Glassreef Tactics — Hold the Living Reef.** A complete offline turn-based tactics game: four reef guardians (Brine Turtle, Seahorse Lancer, Octopus Inkweaver, Crab Slinger) against silt sharks, urchin brutes, glass eels and the Maw of Silt, across three hand-built maps. Coral is cover, kelp hides, vents burn, currents shove you east and shrines heal. Every strike shows a damage forecast first — damage, hit chance, crit, counter, and the exact reason a shot might miss. Flanking, Ink Nova blinds, Pinning Pearl roots, Shellguard shields, Current Charge rewards the ride in, and the Maw telegraphs its 3x3 bite a round ahead. Turn-order strip, enemy AI, demo mode (AI vs AI), procedural WebAudio, particles, screen shake and floating damage numbers included. No network requests, no build step.

## Run it

```sh
node main.ts
python3 -m http.server 8000 --directory game
# then open http://localhost:8000 in desktop Chrome
# demo mode: http://localhost:8000/?demo=1
```

Controls: click a guardian, follow the cyan move tiles, hover an enemy for the forecast, click again to strike. Keys: Tab select, Q ability, Space wait, Enter end turn, arrows + F to confirm a tile, M mute.

---

<sub>Entered on [make.fun](https://make.fun/?ref=theizsst&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
