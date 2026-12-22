import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import {
  ArrowRight,
  BarChart3,
  Brain,
  Menu,
  X,
  Search,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import ScrollReveal from "../components/animations/ScrollReveal";
import StaggerContainer from "../components/animations/StaggerContainer";
import StaggerItem from "../components/animations/StaggerItem";

function Home() {
  const { user, isLoading, logout } = useAuth();
  const [activeSection, setActiveSection] = useState("");
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  useEffect(() => {
    if (!("IntersectionObserver" in window)) {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleSections = entries
          .filter((entry) => entry.isIntersecting)
          .sort((first, second) => second.intersectionRatio - first.intersectionRatio);

        if (visibleSections[0]) {
          setActiveSection(visibleSections[0].target.id);
        }
      },
      {
        rootMargin: "-15% 0px -65% 0px",
        threshold: [0, 0.2, 0.5],
      }
    );

    document
      .querySelectorAll("#features, #journey, #intelligence")
      .forEach((section) => observer.observe(section));

    return () => observer.disconnect();
  }, []);

  const closeMenu = () => setIsMenuOpen(false);

  const handleSignOut = async () => {
    setSignOutError("");
    setIsSigningOut(true);

    try {
      await logout();
    } catch {
      setSignOutError(
        "Could not confirm sign-out with the server. Your browser was signed out, but the session may return if you reload."
      );
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <div className="buyflow-app">
      {/* ================= NAVBAR ================= */}
      <header className="navbar">
        <div className="navbar-inner">
          <Link to="/" className="brand" aria-label="BUYFLOW home" onClick={closeMenu}>
            <div className="brand-mark">B</div>
            <span>BUYFLOW</span>
          </Link>

          <nav
            className={`nav-links${isMenuOpen ? " is-open" : ""}`}
            id="landing-navigation"
            aria-label="Main navigation"
          >
            <a
              href="#features"
              className={activeSection === "features" ? "active" : ""}
              aria-current={activeSection === "features" ? "location" : undefined}
              onClick={closeMenu}
            >
              Features
            </a>
            <a
              href="#journey"
              className={activeSection === "journey" ? "active" : ""}
              aria-current={activeSection === "journey" ? "location" : undefined}
              onClick={closeMenu}
            >
              Journey
            </a>
            <a
              href="#intelligence"
              className={activeSection === "intelligence" ? "active" : ""}
              aria-current={activeSection === "intelligence" ? "location" : undefined}
              onClick={closeMenu}
            >
              Intelligence
            </a>
            {!isLoading && !user && (
              <>
                <Link
                  to="/login"
                  className="mobile-account-link"
                  onClick={closeMenu}
                >
                  Log in
                </Link>
                <Link
                  to="/register"
                  className="mobile-account-link"
                  onClick={closeMenu}
                >
                  Register
                </Link>
              </>
            )}
            {!isLoading && user && (
              <>
                <Link
                  to="/profile"
                  className="account-nav-link"
                  onClick={closeMenu}
                >
                  Profile
                </Link>
                <button
                  type="button"
                  className="nav-logout account-nav-link"
                  onClick={() => {
                    closeMenu();
                    void handleSignOut();
                  }}
                  disabled={isSigningOut}
                  aria-busy={isSigningOut}
                >
                  {isSigningOut ? "Signing out..." : "Sign out"}
                </button>
              </>
            )}
          </nav>

          <div className="nav-actions">
            {!isLoading && !user && (
              <Link to="/login" className="login-button">
                Log in
              </Link>
            )}
            <RippleLink
              to={user ? "/dashboard" : "/register"}
              className={`nav-cta${isLoading ? " is-pending" : ""}`}
              aria-disabled={isLoading}
              tabIndex={isLoading ? -1 : undefined}
              onClick={(event) => {
                if (isLoading) {
                  event.preventDefault();
                }
              }}
            >
              {isLoading ? "Checking session..." : user ? "Dashboard" : "Get Started"}
              <ArrowRight size={15} aria-hidden="true" />
            </RippleLink>
          </div>

          <button
            type="button"
            className="mobile-menu-toggle"
            aria-label={isMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={isMenuOpen}
            aria-controls="landing-navigation"
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            {isMenuOpen ? (
              <X size={20} aria-hidden="true" />
            ) : (
              <Menu size={20} aria-hidden="true" />
            )}
          </button>
        </div>
        {signOutError && (
          <p className="nav-auth-error" role="alert">
            {signOutError}
          </p>
        )}
      </header>

      {/* ================= HERO ================= */}
      <main>
        <section className="hero-section">
          <StaggerContainer
            className="hero-grid"
            delayChildren={0.05}
            staggerChildren={0.1}
          >
            <StaggerItem className="hero-content">
              <div className="eyebrow">
                <span className="eyebrow-dot"></span>
                AI-powered customer intelligence
              </div>

              <h1>
                Understand
                <br />
                every <span>customer.</span>
              </h1>

              <p className="hero-description">
                BUYFLOW connects the entire customer journey — from the first
                product view to the final purchase — and transforms behavior
                into actionable intelligence.
              </p>

              <div className="hero-buttons">
                <RippleLink to="/products" className="primary-button">
                  Explore BUYFLOW
                  <ArrowRight size={17} aria-hidden="true" />
                </RippleLink>

                <a className="secondary-button" href="#journey">
                  See how it works
                </a>
              </div>

              <div className="hero-trust">
                <div className="trust-avatars">
                  <span>J</span>
                  <span>A</span>
                  <span>R</span>
                  <span>+</span>
                </div>

                <div>
                  <strong>Built around customer behavior</strong>
                  <p>Track. Analyze. Personalize.</p>
                </div>
              </div>
            </StaggerItem>

            {/* ================= HERO VISUAL ================= */}
            <StaggerItem className="hero-visual">
              <div className="visual-glow"></div>

              <div className="analytics-window">
                <div className="window-topbar">
                  <div className="window-dots">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>

                  <div className="window-title">
                    Customer Intelligence
                  </div>

                  <div className="live-status">
                    <span></span>
                    Live
                  </div>
                </div>

                <div className="analytics-body">
                  <div className="analytics-heading">
                    <div>
                      <span>OVERVIEW</span>
                      <h3>Purchase Journey</h3>
                    </div>

                    <span className="period-button">Last 30 days</span>
                  </div>

                  <div className="metric-row">
                    <Metric
                      label="Visitors"
                      value="24.8K"
                      change="+12.4%"
                    />

                    <Metric
                      label="Conversions"
                      value="3.42K"
                      change="+18.7%"
                    />

                    <Metric
                      label="Revenue"
                      value="₹8.6L"
                      change="+24.2%"
                    />
                  </div>

                  <div className="journey-chart">
                    <div className="chart-header">
                      <span>Customer activity</span>
                      <TrendingUp size={15} />
                    </div>

                    <div className="chart-area">
                      <div className="chart-grid-line line-one"></div>
                      <div className="chart-grid-line line-two"></div>
                      <div className="chart-grid-line line-three"></div>

                      <div className="chart-path"></div>

                      <span className="chart-dot dot-one"></span>
                      <span className="chart-dot dot-two"></span>
                      <span className="chart-dot dot-three"></span>
                      <span className="chart-dot dot-four"></span>
                      <span className="chart-dot dot-five"></span>
                    </div>

                    <div className="chart-labels">
                      <span>Discover</span>
                      <span>Explore</span>
                      <span>Cart</span>
                      <span>Checkout</span>
                      <span>Purchase</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* AI floating card */}
              <div className="ai-floating-card">
                <div className="floating-icon ai-icon">
                  <Sparkles size={17} />
                </div>

                <div>
                  <span>AI Recommendation</span>
                  <strong>92% match</strong>
                </div>
              </div>

              {/* Conversion floating card */}
              <div className="conversion-floating-card">
                <div className="floating-icon">
                  <TrendingUp size={17} />
                </div>

                <div>
                  <span>Conversion rate</span>
                  <strong>+18.4%</strong>
                </div>
              </div>
            </StaggerItem>
          </StaggerContainer>
        </section>

        {/* ================= JOURNEY ================= */}
        <ScrollReveal
          as="section"
          className="journey-section"
          id="journey"
          duration={0.65}
        >
          <div className="section-header centered">
            <span className="section-label">THE CUSTOMER JOURNEY</span>

            <h2>
              From first click
              <br />
              to <span>final purchase.</span>
            </h2>

            <p>
              BUYFLOW captures every important interaction and turns a
              fragmented shopping experience into one connected journey.
            </p>
          </div>

          <StaggerContainer
            className="journey-flow"
            delayChildren={0.04}
            staggerChildren={0.08}
          >
            <JourneyStep
              number="01"
              icon={<Search size={21} />}
              title="Discover"
              description="Customer discovers your products."
            />

            <JourneyConnector />

            <JourneyStep
              number="02"
              icon={<ShoppingBag size={21} />}
              title="Explore"
              description="Customer views and compares products."
            />

            <JourneyConnector />

            <JourneyStep
              number="03"
              icon={<Users size={21} />}
              title="Engage"
              description="Customer adds products to cart."
            />

            <JourneyConnector />

            <JourneyStep
              number="04"
              icon={<BarChart3 size={21} />}
              title="Purchase"
              description="Customer completes the transaction."
            />
          </StaggerContainer>
        </ScrollReveal>

        {/* ================= FEATURES ================= */}
        <ScrollReveal
          as="section"
          className="features-section"
          id="features"
          duration={0.65}
        >
          <div className="section-header">
            <span className="section-label">THE BUYFLOW ENGINE</span>

            <h2>
              One platform.
              <br />
              <span>Three powerful layers.</span>
            </h2>
          </div>

          <StaggerContainer
            className="feature-grid"
            delayChildren={0.04}
            staggerChildren={0.09}
          >
            <FeatureCard
              icon={<Users size={22} />}
              number="01"
              title="Customer Journey"
              description="Understand exactly how customers move through your product experience."
              to="/journey"
            />

            <FeatureCard
              icon={<BarChart3 size={22} />}
              number="02"
              title="Behavior Analytics"
              description="Analyze funnels, conversions, purchases, and customer behavior."
              to="/analytics"
            />

            <FeatureCard
              icon={<Brain size={22} />}
              number="03"
              title="AI Recommendations"
              description="Use intelligent recommendations to personalize the next step for every customer."
              to="/recommendations"
            />
          </StaggerContainer>
        </ScrollReveal>

        {/* ================= INTELLIGENCE ================= */}
        <ScrollReveal
          as="section"
          className="intelligence-section"
          id="intelligence"
          duration={0.65}
        >
          <div className="intelligence-card">
            <div className="intelligence-content">
              <div className="section-label">INTELLIGENT COMMERCE</div>

              <h2>
                Don't just know
                <br />
                what happened.
                <br />
                <span>Know what comes next.</span>
              </h2>

              <p>
                BUYFLOW combines customer behavior, journey analytics, and
                machine learning to help turn historical activity into
                personalized product recommendations.
              </p>

              <RippleLink to="/recommendations" className="dark-button">
                Discover the intelligence layer
                <ArrowRight size={17} aria-hidden="true" />
              </RippleLink>
            </div>

            <div className="intelligence-visual">
              <div className="recommendation-panel">
                <div className="recommendation-header">
                  <div>
                    <span>FOR YOU</span>
                    <h3>Recommended products</h3>
                  </div>

                  <Sparkles size={19} />
                </div>

                <RecommendationItem
                  name="Minimal Leather Backpack"
                  category="Lifestyle"
                  match="96%"
                />

                <RecommendationItem
                  name="Urban Everyday Sneakers"
                  category="Footwear"
                  match="91%"
                />

                <RecommendationItem
                  name="Classic Chronograph"
                  category="Accessories"
                  match="87%"
                />
              </div>
            </div>
          </div>
        </ScrollReveal>

        {/* ================= FOOTER ================= */}
        <ScrollReveal as="footer" className="footer" delay={0.05}>
          <div className="footer-brand">
            <div className="brand-mark">B</div>
            <span>BUYFLOW</span>
          </div>

          <p>Understand. Predict. Personalize.</p>

          <span className="footer-copy">
            © 2026 BUYFLOW
          </span>
        </ScrollReveal>
      </main>
    </div>
  );
}

/* ================= COMPONENTS ================= */

function Metric({ label, value, change }) {
  return (
    <div className="metric">
      <span>{label}</span>

      <strong>{value}</strong>

      <small>{change}</small>
    </div>
  );
}

function JourneyStep({ number, icon, title, description }) {
  return (
    <StaggerItem className="journey-step">
      <div className="journey-number">{number}</div>

      <div className="journey-icon">{icon}</div>

      <h3>{title}</h3>

      <p>{description}</p>
    </StaggerItem>
  );
}

function JourneyConnector() {
  return (
    <div className="journey-connector">
      <span></span>
      <ArrowRight size={15} />
    </div>
  );
}

function FeatureCard({ icon, number, title, description, to }) {
  return (
    <StaggerItem className="feature-card" hoverLift>
      <div className="feature-top">
        <div className="feature-icon">{icon}</div>

        <span>{number}</span>
      </div>

      <h3>{title}</h3>

      <p>{description}</p>

      <Link to={to} className="feature-link">
        Explore
        <ArrowRight size={15} aria-hidden="true" />
      </Link>
    </StaggerItem>
  );
}

function RippleLink({ children, className = "", onPointerDown, ...props }) {
  const [ripple, setRipple] = useState(null);
  const rippleId = useRef(0);
  const timer = useRef(null);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    []
  );

  const handlePointerDown = (event) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const currentRippleId = rippleId.current + 1;
    rippleId.current = currentRippleId;

    setRipple({
      id: currentRippleId,
      x: event.clientX - bounds.left,
      y: event.clientY - bounds.top,
    });

    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setRipple((current) =>
        current?.id === currentRippleId ? null : current
      );
    }, 650);

    onPointerDown?.(event);
  };

  return (
    <Link
      {...props}
      className={`${className} ripple-link`.trim()}
      onPointerDown={handlePointerDown}
    >
      <span className="ripple-link-content">{children}</span>
      {ripple && (
        <span
          key={ripple.id}
          className="ripple-wave"
          style={{ left: ripple.x, top: ripple.y }}
          aria-hidden="true"
        />
      )}
    </Link>
  );
}

function RecommendationItem({ name, category, match }) {
  return (
    <div className="recommendation-item">
      <div className="product-placeholder">
        <ShoppingBag size={18} />
      </div>

      <div className="product-info">
        <strong>{name}</strong>
        <span>{category}</span>
      </div>

      <div className="match">
        <strong>{match}</strong>
        <span>match</span>
      </div>
    </div>
  );
}

export default Home;