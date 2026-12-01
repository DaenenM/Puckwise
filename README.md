# Puckwise

A React + TypeScript (Vite) app for browsing NHL games, standings, team stats, and player stats. Data comes live from the public NHL API.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production build
npm run lint
```

## Features

- **Games**: the weekly schedule with live and final scores, broadcast networks, and team records. You can filter it by team. Click a game to open its matchup page.
- **Matchup**: the head-to-head history between the two teams over the last 3, 5, or 10 seasons. It shows the series record, a win-share bar, recent form chips, and every game with the winner highlighted. Below that are a side-by-side "tale of the tape" for this season and each team's top scorers.
- **Game center** (on the matchup page once a game starts): goals by period with scorer, assists and their season totals, PP/SH/EN tags, the score after each goal and highlight links. It also shows any shootout attempts, penalties, a goals and shots table by period, the three stars, team stats, and a sortable box score (forwards, defense, goalies) for each team. While a game is live, the scoreboard shows the period and clock and everything refreshes every 30 seconds.
- **Teams**: standings, team stats (PP%, PK%, GF/GA per game, shots, faceoffs), and home/road splits. You can sort any column and filter by conference or division.
- **Team page**: the team's league rank in each stat, last 10 results, upcoming games (each links to its matchup), and the team's skater and goalie stats.
- **Players**: every skater and goalie. You can search by name and filter by season (last 10 years), regular season or playoffs, team, position, and minimum games played. Every column sorts.
- **Player page**: bio, current-season numbers, the last 5 games, and an NHL career table split by season.

- **Parlay**: a builder form. You choose the slate date, how many parlays to build, how many legs each one has, the bet types (moneyline, over/under, goals, assists, points, shots on goal), and the minimum games played for players. The app scores every option on the slate and builds the parlays, each in its own container with its hit chance and fair odds. Parlay 1 is the most likely. No player and no game's moneyline or total is used in more than one parlay, and each parlay's legs come from different games when the slate allows. Each leg shows its probability, a projection, season and last-10 averages, opponent strength, and a hit/miss strip for recent games. A "Next best picks" list shows strong legs that weren't used.
- **Recommended lines**: for each player and stat, the model scores the lines books commonly offer (points 0.5–2.5, goals and assists 0.5–1.5, shots 1.5–5.5, game totals over or under 4.5–7.5). It recommends the highest line with at least a 65% chance. If no line clears 65%, it uses the safest line. Each leg shows the whole ladder with the recommended line starred. One more point or shot usually costs 20–35 points of hit chance, so most recommendations are the lowest line (2+ shots, 1+ point); elite shooters move up to 3+ shots. Player picks are written as "2+ shots" rather than "over 1.5 shots"; game totals keep the "Over 5.5 goals" form.
- **Generate again**: pressing Generate a second time with the same settings builds a new set (Set 2, Set 3, …). Each slot is drawn at random from the strongest few eligible legs, weighted toward higher probability and away from legs in the previous set. Changing any setting starts over from the model's top picks. Recent game logs are cached for 10 minutes, so regenerating is instant.
- **Target odds (optional)**: set a minimum and/or maximum for each parlay's odds in American format (e.g. +300 to +700), or use a preset (Safer, Balanced, Long shot). Each parlay is re-lined to land in the range with the smallest departure from the recommended lines. A search over every combination of lines (`tuneToOdds`) counts a one-line move as 1, a two-line move as 4, switching a total to the other side as +4, and taking a moneyline underdog as 9, so changes spread across legs and betting against the model's pick is a last resort. Adjusted legs are tagged, the ladder stars the recommended line and highlights the one used, and if a range can't be reached with the chosen number of legs the parlay shows the closest possible with a suggestion.

### Parlay model ([src/utils/parlay.ts](src/utils/parlay.ts))

- **Player props:**
  1. Start from the player's season rate per game. With few games played, it is pulled toward the league average for his position (forward or defense).
  2. Blend that 60/40 with his last-10-games rate.
  3. Scale it by how many goals or shots the opponent allows compared with league average, and by home ice.
  4. Convert it to P(stat ≥ line) with a Poisson model.
  5. Blend that 70/30 with his actual hit rate on the line over the last 10 games.
  6. Repeat for every line on the ladder and recommend one (see above).
- **Who is excluded:** players who haven't played in 8+ days (likely injured or scratched) and players averaging under about 11 minutes a game.
- **Team bets:** expected goals for each team come from season and last-10 attack and defense, pulled 45% back toward league average (the NHL has high parity), plus home ice. A Poisson score grid gives win and total probabilities. Ties go to OT/shootout: the home team wins 52% of those, and the deciding goal counts toward the total.
- **Calibration (2026-27, 430 games):** averaged over every matchup, the model predicts over 5.5 at 60.2% (actual 58.6%) and over 6.5 at 49.3% (actual 48.1%). It gives the home team 53.1% (actual 52.1%).
- **Limits:**
  - The NHL API has no sportsbook odds, so the app can't compare against a book's price. Line recommendations are based on hit chance only, and "fair odds" are the model's own price.
  - The combined probability assumes legs are independent.
  - These are estimates, not guarantees.

### Color coding

Stat cells are colored by percentile within the group being compared: the whole league for team tables, or the filtered player pool for player tables.

| Color | Meaning |
|---|---|
| Green (bold, tinted) | Top 10% |
| Light green | Top 30% |
| White | Average |
| Orange | Bottom 30% |
| Red (tinted) | Bottom 10% |

For stats where lower is better (GA, GAA, giveaways, shots against), the scale is flipped.

## API and CORS

The NHL endpoints (`api-web.nhle.com`, `api.nhle.com/stats`) don't send CORS headers, so the browser can't call them directly. `vite.config.ts` proxies `/nhl-web/*` and `/nhl-stats/*` to them in both `dev` and `preview`.

**Deploying (Render):** `render.yaml` sets the site up as a free Render static site. In Render choose **New → Blueprint** and connect this repo. It builds with `npm ci && npm run build` on Node 22, publishes `dist/`, and adds three rewrite rules: `/nhl-web/*` and `/nhl-stats/*` forward to the NHL APIs (the same job the Vite dev proxy does locally), and every other path serves `index.html` so deep links like `/team/EDM` survive a refresh.

After the first deploy, open the Players page to confirm the data passthrough works. Render's docs allow a full URL as a rewrite destination but don't explicitly say requests are forwarded to another domain or that query strings carry through, and the stats data depends on query strings. If data doesn't load, the fallback is a small Render web service (a few lines of Node that serve `dist/` and forward the two API paths). Free web services sleep when idle, so the first visit after a quiet period is slow.

The app avoids the `/now` and `/current` endpoints. They 307-redirect to the absolute NHL domain, which would bypass the proxy.

## Structure

```
src/
  api/          nhl.ts (fetchers, head-to-head logic), queries.ts (React Query hooks), types.ts
  components/   DataTable (sortable, color-coded), playerColumns, ui primitives
  pages/        Games, Matchup, Teams, Team, Players, Player
  utils/        formatting, percentile tiers, game status
```
