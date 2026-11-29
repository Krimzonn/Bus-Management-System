import { useEffect, useRef, useState } from "react";
import BrandLogo from "../components/BrandLogo.jsx";
import Icon from "../components/Icon.jsx";
import { navigate } from "../utils/navigation.js";
import "../landing.css";

// Drop a real photograph at client/public/images/hero-coach.jpg.
// If it is missing or fails to load, an SVG illustration is shown instead.
const HERO_IMAGE = "/images/hero-coach.jpg";
const HERO_ALT = "A modern touring coach on the road";

const NAV = [
  { id: "services", label: "Services" },
  { id: "platform", label: "Platform" },
];

const ASSURANCES = [
  "Role-based access",
  "Audit trail",
  "Desktop, tablet and mobile",
];

const SERVICES = [
  {
    icon: "bus",
    title: "Fleet and maintenance",
    text: "Keep every vehicle’s status, service history, fuel records and upcoming maintenance in a single record.",
  },
  {
    icon: "route",
    title: "Routes",
    text: "Maintain routes and their availability, so a blocked route never reaches a schedule.",
  },
  {
    icon: "calendar",
    title: "Scheduling and assignments",
    text: "Assign buses, drivers and routes with eligibility checks and clash prevention built in.",
  },
  {
    icon: "users",
    title: "Drivers and licences",
    text: "Track driver availability and licence validity, with early warning before a licence expires.",
  },
  {
    icon: "file",
    title: "Recruitment",
    text: "Receive applications, record interviews and register selected applicants as drivers.",
  },
  {
    icon: "activity",
    title: "Reports",
    text: "Review fleet, schedule, fuel and maintenance activity over any date range, and export it.",
  },
];

const PRINCIPLES = [
  {
    title: "Access that matches the role",
    text: "Every request is checked on the server against the user’s role, so people see and do only what their role allows.",
  },
  {
    title: "A record you can trust",
    text: "Important account and sign-in activity is written to an append-only audit trail that administrators can review.",
  },
  {
    title: "Ready on any screen",
    text: "A responsive interface that works on desktop, tablet and mobile, in the office or on the move.",
  },
];

function prefersReducedMotion() {
  return Boolean(
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
}

function scrollToSection(id) {
  const target = document.getElementById(id);
  if (!target) return;
  target.scrollIntoView({
    behavior: prefersReducedMotion() ? "auto" : "smooth",
    block: "start",
  });
  // Move keyboard / screen-reader focus to the section that was scrolled to.
  target.focus({ preventScroll: true });
}

// Keeps normal browser behaviour (new tab, copy link, middle click) for
// modified clicks; a plain left click is handled in-app without a reload.
function handleClientNav(event, go) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  event.preventDefault();
  go();
}

// Adds "is-in" to every [data-reveal] element as it scrolls into view.
function useReveal(rootRef) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const items = root.querySelectorAll("[data-reveal]");

    if (!("IntersectionObserver" in window) || prefersReducedMotion()) {
      items.forEach((item) => item.classList.add("is-in"));
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" },
    );
    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [rootRef]);
}

// Placeholder shown until a real photograph is available.
// Colors come from classes in landing.css (design tokens).
function CoachArt() {
  return (
    <svg
      className="lp-art"
      viewBox="0 0 800 640"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={HERO_ALT}
    >
      <rect className="lp-art-bg" width="800" height="640" />
      {[80, 160, 240, 320, 400, 480, 560, 640].map((y) => (
        <line key={y} className="lp-art-grid" x1="0" y1={y} x2="800" y2={y} />
      ))}
      {[100, 200, 300, 400, 500, 600, 700].map((x) => (
        <line key={x} className="lp-art-grid" x1={x} y1="0" x2={x} y2="640" />
      ))}
      <line className="lp-art-road" x1="0" y1="470" x2="800" y2="470" />
      <line className="lp-art-dash" x1="40" y1="520" x2="200" y2="520" />
      <line className="lp-art-dash" x1="300" y1="520" x2="460" y2="520" />
      <line className="lp-art-dash" x1="560" y1="520" x2="720" y2="520" />
      <ellipse className="lp-art-shadow" cx="400" cy="478" rx="320" ry="12" />
      <rect
        className="lp-art-body"
        x="80"
        y="250"
        width="640"
        height="210"
        rx="28"
      />
      <rect
        className="lp-art-roof"
        x="80"
        y="250"
        width="640"
        height="20"
        rx="10"
      />
      {[120, 214, 308, 402, 496].map((x) => (
        <rect
          key={x}
          className="lp-art-window"
          x={x}
          y="288"
          width="80"
          height="66"
          rx="9"
        />
      ))}
      <path
        className="lp-art-window"
        d="M598 288h72a14 14 0 0 1 14 14v52h-86z"
      />
      <rect className="lp-art-stripe" x="80" y="372" width="640" height="9" />
      <rect className="lp-art-lower" x="80" y="396" width="640" height="64" />
      <rect
        className="lp-art-light"
        x="690"
        y="404"
        width="22"
        height="14"
        rx="5"
      />
      <circle className="lp-art-wheel" cx="220" cy="462" r="42" />
      <circle className="lp-art-hub" cx="220" cy="462" r="18" />
      <circle className="lp-art-wheel" cx="560" cy="462" r="42" />
      <circle className="lp-art-hub" cx="560" cy="462" r="18" />
    </svg>
  );
}

export default function LandingPage({ onAccessPortal }) {
  const rootRef = useRef(null);
  const mainRef = useRef(null);
  const [imageFailed, setImageFailed] = useState(false);
  useReveal(rootRef);

  function handlePortalClick(event) {
    handleClientNav(event, onAccessPortal);
  }

  // Uses the app's existing path navigation; "/register" is already handled
  // by App.jsx for signed-out visitors.
  function handleRegisterClick(event) {
    handleClientNav(event, () => navigate("/register"));
  }

  function handleSectionClick(event, id) {
    event.preventDefault();
    scrollToSection(id);
  }

  function handleSkip(event) {
    event.preventDefault();
    const main = mainRef.current;
    if (!main) return;
    main.focus({ preventScroll: true });
    main.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "start",
    });
  }

  return (
    <div className="lp" ref={rootRef}>
      <a className="lp-skip" href="#lp-main" onClick={handleSkip}>
        Skip to main content
      </a>

      <header className="lp-header">
        <div className="lp-header-in">
          <a
            className="lp-brand"
            href="/"
            onClick={(event) => {
              event.preventDefault();
              window.scrollTo({
                top: 0,
                behavior: prefersReducedMotion() ? "auto" : "smooth",
              });
            }}
            aria-label="Al-Madani Travellers, back to top"
          >
            <BrandLogo prefix="lp" />
          </a>
          <nav className="lp-nav" aria-label="Page sections">
            {NAV.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(event) => handleSectionClick(event, item.id)}
              >
                {item.label}
              </a>
            ))}
          </nav>
          <a
            className="bm-btn bm-btn-primary lp-header-cta"
            href="/login"
            onClick={handlePortalClick}
          >
            Access Portal
          </a>
        </div>
      </header>

      <main id="lp-main" tabIndex={-1} ref={mainRef}>
        {/* Hero */}
        <section className="lp-hero" aria-labelledby="lp-hero-title">
          <div className="lp-hero-copy">
            <div className="lp-hero-copy-in">
              <p className="lp-eyebrow lp-rise" style={{ "--d": "0.05s" }}>
                Transport management platform
              </p>
              <h1
                className="lp-title lp-rise"
                id="lp-hero-title"
                style={{ "--d": "0.15s" }}
              >
                <span>Smarter Transport.</span>
                <span className="lp-title-accent">Smoother Journeys.</span>
              </h1>
              <p className="lp-lead lp-rise" style={{ "--d": "0.28s" }}>
                Al-Madani Travellers brings vehicles, routes, schedules and
                drivers into one secure platform, so every journey is planned
                with clarity and run with confidence.
              </p>
              <div className="lp-actions lp-rise" style={{ "--d": "0.4s" }}>
                <a
                  className="bm-btn bm-btn-primary lp-btn-lg"
                  href="/login"
                  onClick={handlePortalClick}
                >
                  Access Portal
                  <Icon name="arrowRight" size={16} />
                </a>
                <a
                  className="bm-btn lp-btn-lg"
                  href="/register"
                  onClick={handleRegisterClick}
                >
                  Register as an applicant
                </a>
              </div>
              <p className="lp-more lp-rise" style={{ "--d": "0.46s" }}>
                <a
                  className="lp-textlink"
                  href="#services"
                  onClick={(event) => handleSectionClick(event, "services")}
                >
                  Explore our services
                  <Icon name="arrowRight" size={14} />
                </a>
              </p>
              <ul
                className="lp-assure lp-rise"
                role="list"
                style={{ "--d": "0.52s" }}
              >
                {ASSURANCES.map((item) => (
                  <li key={item}>
                    <Icon name="check" size={16} />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="lp-media">
            <div className="lp-frame">
              {imageFailed ? (
                <CoachArt />
              ) : (
                <img
                  src={HERO_IMAGE}
                  alt={HERO_ALT}
                  width="1600"
                  height="1200"
                  fetchPriority="high"
                  decoding="async"
                  onError={() => setImageFailed(true)}
                />
              )}
            </div>
            <div className="lp-badge lp-rise" style={{ "--d": "0.7s" }}>
              <span className="lp-badge-icon">
                <Icon name="shield" size={18} />
              </span>
              <span className="lp-badge-text">
                <strong>Secure by design</strong>
                <span>Role-based access and an audit trail.</span>
              </span>
            </div>
          </div>
        </section>

        {/* Services */}
        <section
          className="lp-section lp-section-alt"
          id="services"
          tabIndex={-1}
          aria-labelledby="lp-services-title"
        >
          <div className="lp-wrap">
            <div className="lp-head" data-reveal>
              <p className="lp-eyebrow">Services</p>
              <h2 className="lp-h2" id="lp-services-title">
                One platform for the whole operation.
              </h2>
              <p className="lp-sub">
                Everything your transport team coordinates today across
                registers, spreadsheets and messages, kept together and kept
                consistent.
              </p>
            </div>
            <ul className="lp-grid" role="list">
              {SERVICES.map((service, index) => (
                <li
                  key={service.title}
                  data-reveal
                  style={{ "--d": `${(index % 3) * 80}ms` }}
                >
                  <article className="lp-card">
                    <span className="lp-card-icon">
                      <Icon name={service.icon} size={20} />
                    </span>
                    <h3>{service.title}</h3>
                    <p>{service.text}</p>
                  </article>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Platform principles */}
        <section
          className="lp-section"
          id="platform"
          tabIndex={-1}
          aria-labelledby="lp-platform-title"
        >
          <div className="lp-wrap">
            <div className="lp-head" data-reveal>
              <p className="lp-eyebrow">Platform</p>
              <h2 className="lp-h2" id="lp-platform-title">
                Built for accountability.
              </h2>
              <p className="lp-sub">
                Operational software earns trust through control and
                traceability. These principles are part of the foundation, not
                an afterthought.
              </p>
            </div>
            <ol className="lp-principles" role="list">
              {PRINCIPLES.map((item, index) => (
                <li
                  key={item.title}
                  data-reveal
                  style={{ "--d": `${index * 80}ms` }}
                >
                  <span className="lp-num">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Closing call to action */}
        <section className="lp-cta" aria-labelledby="lp-cta-title">
          <div className="lp-wrap lp-cta-in" data-reveal>
            <div>
              <p className="lp-eyebrow">Team portal</p>
              <h2 className="lp-h2" id="lp-cta-title">
                Sign in to your Al-Madani Travellers portal.
              </h2>
              <p className="lp-sub">
                Internal accounts are created and managed by your administrator.
              </p>
            </div>
            <div className="lp-cta-actions">
              <a
                className="bm-btn bm-btn-primary lp-btn-lg"
                href="/login"
                onClick={handlePortalClick}
              >
                Access Portal
                <Icon name="arrowRight" size={16} />
              </a>
              <a
                className="bm-btn lp-btn-lg"
                href="/register"
                onClick={handleRegisterClick}
              >
                Register as an applicant
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-in">
          <p>
            © {new Date().getFullYear()} Al-Madani Travellers. All rights
            reserved.
          </p>
          <p>Bus Management System</p>
        </div>
      </footer>
    </div>
  );
}
