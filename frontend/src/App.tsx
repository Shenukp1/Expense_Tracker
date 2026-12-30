// The purpose of this file is to configure client-side routes, auth provider state, and shared AppShell state for protected pages.

import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell, useAppShell } from "./components/AppShell";
import { AuthProvider, useAuth } from "./context/AuthContext";
import LoginPage from "./pages/LoginPage";
import OverviewPage from "./pages/OverviewPage";
import RecurringPage from "./pages/RecurringPage";
import RegisterPage from "./pages/RegisterPage";
import SavingsPage from "./pages/SavingsPage";
import SettingsPage from "./pages/SettingsPage";
import StartPage from "./pages/StartPage";

const BudgetsPage = () => {
  const { user } = useAuth();
  const {
    trackers,
    setTrackers,
    categories,
    isTrackersLoading,
    trackersError,
    refreshTrackers,
    isCreatorOpen,
    setIsCreatorOpen,
    isQuickTxOpen,
    setIsQuickTxOpen,
  } = useAppShell();

  return (
    <StartPage
      embedded
      trackers={trackers}
      onTrackersChange={setTrackers}
      categories={categories}
      isLoading={isTrackersLoading}
      loadError={trackersError}
      onRefreshTrackers={refreshTrackers}
      isCreatorOpen={isCreatorOpen}
      onCreatorOpenChange={setIsCreatorOpen}
      isQuickTxOpen={isQuickTxOpen}
      onQuickTxOpenChange={setIsQuickTxOpen}
      currencyCode={user?.currencyCode ?? "USD"}
    />
  );
};

export const App = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route element={<AppShell />}>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/budgets" element={<BudgetsPage />} />
            <Route path="/recurring" element={<RecurringPage />} />
            <Route path="/savings" element={<SavingsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
