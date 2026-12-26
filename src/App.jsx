import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./hooks/useAuth";
import Login from "./pages/Login";
import Professor from "./pages/Professor";
import Painel from "./pages/Painel";
import Admin from "./pages/Admin";
import "./App.css";

function Protegida({ children, admin = false }) {
  const { user, profile } = useAuth();
  if (!user) return <Navigate to="/" replace />;
  if (admin && profile.papel !== "admin") return <Navigate to="/professor" replace />;
  return children;
}

function RotaLogin() {
  const { user, profile } = useAuth();
  if (user && profile) {
    return <Navigate to={profile.papel === "admin" ? "/admin" : "/professor"} replace />;
  }
  return <Login />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RotaLogin />} />
          <Route path="/professor" element={<Protegida><Professor /></Protegida>} />
          <Route path="/painel" element={<Protegida><Painel /></Protegida>} />
          <Route path="/admin" element={<Protegida admin><Admin /></Protegida>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
