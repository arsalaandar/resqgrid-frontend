import { Navigate, Route, Routes } from "react-router-dom";
import { HOME, RequireAuth, RoleGate, Shell } from "./components/Shell";
import { AdminAccountsPage, AdminIncidentsPage } from "./pages/Admin";
import ChangePasswordPage from "./pages/ChangePassword";
import { AssignedPage, MyReportsPage } from "./pages/IncidentLists";
import LandingPage from "./pages/Landing";
import LoginPage from "./pages/Login";
import PrivacyPage from "./pages/Privacy";
import { AddPhotosPage, ReportPage } from "./pages/Report";
import { useSession } from "./lib/hooks";

function Home() {
  const session = useSession();
  return <Navigate to={session ? HOME[session.role] : "/login"} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/change-password" element={<ChangePasswordPage />} />
        <Route element={<Shell />}>
          <Route path="/reports" element={<RoleGate roles={["CITIZEN", "OFFICIAL"]}><MyReportsPage /></RoleGate>} />
          <Route path="/assigned" element={<RoleGate roles={["OFFICIAL"]}><AssignedPage /></RoleGate>} />
          <Route path="/report/new" element={<RoleGate roles={["CITIZEN", "OFFICIAL"]}><ReportPage /></RoleGate>} />
          <Route path="/report/:id/photos" element={<RoleGate roles={["CITIZEN", "OFFICIAL"]}><AddPhotosPage /></RoleGate>} />
          <Route path="/admin/incidents" element={<RoleGate roles={["ADMIN", "SUPER_ADMIN"]}><AdminIncidentsPage /></RoleGate>} />
          <Route path="/admin/accounts" element={<RoleGate roles={["ADMIN", "SUPER_ADMIN"]}><AdminAccountsPage /></RoleGate>} />
        </Route>
      </Route>
      <Route path="*" element={<Home />} />
    </Routes>
  );
}