import React from "react";
import { createRoot } from "react-dom/client";
import App from "./ui/App";
import { installDomLocalization } from "./i18n/runtime";
import "./ui/spengler.css";
import "./ui/europe.css";
import "./ui/spengler.css";
import "./ui/coachRecord.css";
import "./ui/entryForm.css";
import "./ui/entryReport.css";
import "./ui/goalie-rotation.css";
import "./ui/media-pledge.css";
import "./ui/role-trials.css";
import "./ui/transitionPanel.css";
import "./ui/arenaLoading.css";
import "./ui/styles.css";
import "./ui/workspace.css";
import "./ui/premium.css";
import "./ui/draft.css";
import "./ui/organization.css";
import "./ui/management-revolution.css";
import BroadcastDemo from "./ui/BroadcastDemo";
const ModelLab = React.lazy(() => import("./ui/ModelLab"));
installDomLocalization();
// `?demo=broadcast` (or a packaged preview) opens a live match broadcast
// without a career, for quick previews of the 3D match.
const demo =
  new URLSearchParams(location.search).get("demo") ??
  (globalThis as { __NHL_DEMO__?: string }).__NHL_DEMO__;
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {demo === "broadcast" ? <BroadcastDemo /> : demo === "models" ? (
      <React.Suspense fallback={<div role="status">Loading 3D…</div>}><ModelLab /></React.Suspense>
    ) : <App />}
  </React.StrictMode>,
);
import "./ui/scouting.css";
import "./ui/conversation.css";
import "./ui/trade-desk.css";
import "./ui/ratings.css";
import "./ui/manager-control.css";
import "./ui/free-agency.css";
import "./ui/contract-desk.css";
import "./ui/captain-meeting.css";
import "./ui/matchday.css";
import "./ui/openingBoard.css";
import "./ui/gameFlow.css";
import "./ui/tactics-board.css";
import "./ui/competitions.css";
import "./ui/leadership.css";
import "./ui/broadcast.css";
import "./ui/benchDesk.css";
import "./ui/cards.css";
import "./ui/player-requests.css";
import "./ui/polish.css";
import "./ui/select.css";

import "./ui/frontOffice.css";
import "./ui/finance.css";
import "./ui/league-center.css";
import "./ui/trade-deadline.css";
import "./ui/brand.css";
import "./ui/season-lobby.css";
import "./ui/office.css";
import "./ui/pregame.css";
import "./ui/keyMatch.css";
import "./ui/keyBench.css";
import "./ui/frequency.css";
import "./ui/highlightReview.css";
import "./ui/report.css";
import "./ui/world.css";
import "./ui/clubStudio.css";
import "./ui/worldAcademy.css";
import "./ui/division-race.css";
import "./ui/operations.css";
import "./ui/market.css";
import "./ui/scoutDossier.css";
import "./ui/interviews.css";
import "./ui/resourceSettings.css";
import "./ui/clubKit.css";
import "./ui/locker.css";
import "./ui/league-archive.css";

import "./ui/europeanOffice.css";
import "./ui/marketOffice.css";
import "./ui/releaseClause.css";
import "./ui/tradeProtection.css";
import "./ui/dealRoom.css";
import "./ui/leaguePulse.css";
import "./ui/coachWatch.css";
import "./ui/discussion.css";
import "./ui/clubHonours.css";
import "./ui/turnoverBoard.css";
import "./ui/draftForm.css";
import "./ui/contract-rules.css";
import "./ui/personal-training.css";
