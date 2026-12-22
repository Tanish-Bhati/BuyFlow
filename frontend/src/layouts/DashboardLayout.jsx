import {
  BarChart3,
  Menu,
  ShoppingCart,
  Users,
  TrendingUp,
  Package,
  LogOut,
  X,
} from "lucide-react";
import {
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import AnimatedPage from "../components/animations/AnimatedPage";
import { AnimatePresence, m, useReducedMotion } from "framer-motion";

function DashboardLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  const isActive = (path) => {
    return (
      location.pathname === path ||
      (path === "/products" && location.pathname.startsWith("/products/")) ||
      (path === "/journey" && location.pathname === "/customer-journey")
    );
  };

  const closeMobileNav = () => setIsMobileNavOpen(false);

  const handleLogout = async () => {
    closeMobileNav();
    let logoutNotice;

    try {
      await logout();
    } catch {
      logoutNotice =
        "Could not confirm sign-out with the server. Your browser was signed out, but the session may return if you reload.";
    }

    navigate("/login", {
      replace: true,
      state: logoutNotice ? { logoutNotice } : undefined,
    });
  };

  return (
    <div className="dashboard-page">

      {/* Sidebar */}
      <AnimatePresence>
        {isMobileNavOpen && (
          <m.button
            type="button"
            className="dashboard-mobile-overlay"
            aria-label="Close application navigation"
            onClick={closeMobileNav}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0.01 : 0.18 }}
          />
        )}
      </AnimatePresence>

      <aside
        id="dashboard-sidebar"
        className={`dashboard-sidebar${isMobileNavOpen ? " is-open" : ""}`}
      >

        <Link to="/" className="dashboard-logo" onClick={closeMobileNav}>
          BUY<span>FLOW</span>
        </Link>

        <nav className="dashboard-nav" aria-label="Application navigation">

          <Link
            to="/dashboard"
            onClick={closeMobileNav}
            className={`dashboard-nav-item ${
              isActive("/dashboard") ? "active" : ""
            }`}
          >
            <BarChart3 size={18} />
            Dashboard
          </Link>

          <Link
            to="/journey"
            onClick={closeMobileNav}
            className={`dashboard-nav-item ${
              isActive("/journey") ? "active" : ""
            }`}
          >
            <TrendingUp size={18} />
            Customer Journey
          </Link>

          <Link
            to="/analytics"
            onClick={closeMobileNav}
            className={`dashboard-nav-item ${
              isActive("/analytics") ? "active" : ""
            }`}
          >
            <BarChart3 size={18} />
            Analytics
          </Link>

          <Link
            to="/recommendations"
            onClick={closeMobileNav}
            className={`dashboard-nav-item ${
              isActive("/recommendations") ? "active" : ""
            }`}
          >
            <Package size={18} />
            Recommendations
          </Link>

          <Link
            to="/products"
            onClick={closeMobileNav}
            className={`dashboard-nav-item ${
              isActive("/products") ? "active" : ""
            }`}
          >
            <ShoppingCart size={18} />
            Products
          </Link>

        </nav>

        <div className="dashboard-sidebar-bottom">

          <Link
            to="/"
            className="dashboard-nav-item"
            onClick={closeMobileNav}
          >
            ←
            Back to website
          </Link>

          <Link
            to="/profile"
            onClick={closeMobileNav}
            className={`dashboard-nav-item ${
              isActive("/profile") ? "active" : ""
            }`}
          >
            <Users size={18} />
            Profile
          </Link>

          <div className="dashboard-sidebar-profile">
            <div className="dashboard-sidebar-avatar">
              {user?.name?.charAt(0)?.toUpperCase() || "U"}
            </div>
            <div className="dashboard-sidebar-profile-copy">
              <strong>{user?.name || "Account"}</strong>
              <span>{user?.email || "Signed in"}</span>
            </div>
          </div>

          <button
            type="button"
            className="dashboard-nav-item dashboard-signout"
            onClick={handleLogout}
          >
            <LogOut size={18} />
            Sign out
          </button>

        </div>

      </aside>

      {/* Main Application Area */}
      <main className="dashboard-main">
        <header className="dashboard-mobile-header">
          <button
            type="button"
            className="dashboard-mobile-menu"
            aria-label={
              isMobileNavOpen
                ? "Close application navigation"
                : "Open application navigation"
            }
            aria-expanded={isMobileNavOpen}
            aria-controls="dashboard-sidebar"
            onClick={() => setIsMobileNavOpen((isOpen) => !isOpen)}
          >
            {isMobileNavOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <Link
            to="/dashboard"
            className="dashboard-mobile-brand"
            onClick={closeMobileNav}
          >
            BUYFLOW
          </Link>
        </header>

        {/* Page Content */}
        <AnimatedPage />

      </main>

    </div>
  );
}

export default DashboardLayout;