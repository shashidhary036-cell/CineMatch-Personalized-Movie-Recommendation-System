import { Navigate, useLocation } from "react-router-dom";
import { useCineMatch } from "../context/CineMatchContext";

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, authLoading } = useCineMatch();
  const location = useLocation();

  if (authLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-24 flex items-center justify-center">
        <div className="glass-panel rounded-2xl px-6 py-4 text-xs font-mono text-violet-200 flex items-center gap-3">
          <span className="h-2.5 w-2.5 rounded-full bg-violet-400 animate-pulse" />
          Verifying session with CineMatch API...
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return children;
}
