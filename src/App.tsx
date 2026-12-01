import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import GamesPage from './pages/GamesPage';
import MatchupPage from './pages/MatchupPage';
import TeamsPage from './pages/TeamsPage';
import TeamPage from './pages/TeamPage';
import PlayersPage from './pages/PlayersPage';
import PlayerPage from './pages/PlayerPage';
import ParlayPage from './pages/ParlayPage';

export default function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand">
            <span className="brand-mark">◆</span> Puck<span>wise</span>
          </NavLink>
          <nav>
            <NavLink to="/" end>Games</NavLink>
            <NavLink to="/teams">Teams</NavLink>
            <NavLink to="/players">Players</NavLink>
            <NavLink to="/parlay">Parlay</NavLink>
          </nav>
        </div>
      </header>
      <main className="container">
        <Routes>
          <Route path="/" element={<GamesPage />} />
          <Route path="/game/:id" element={<MatchupPage />} />
          <Route path="/teams" element={<TeamsPage />} />
          <Route path="/team/:abbrev" element={<TeamPage />} />
          <Route path="/players" element={<PlayersPage />} />
          <Route path="/player/:id" element={<PlayerPage />} />
          <Route path="/parlay" element={<ParlayPage />} />
          <Route path="*" element={<div className="state">Page not found.</div>} />
        </Routes>
      </main>
      <footer className="footer">Puckwise · Data from the public NHL API · Not affiliated with the NHL</footer>
    </div>
  );
}
