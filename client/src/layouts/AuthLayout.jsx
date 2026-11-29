import { useRef } from "react";
import BrandLogo from "../components/BrandLogo.jsx";
import Icon from "../components/Icon.jsx";
import "../styles/auth.css";

// Original illustration drawn with SVG: a stylised bus on a route line.
// All colors come from classes in styles/auth.css (design tokens).
function BusIllustration() {
  return (
    <svg
      className="au-ill"
      viewBox="0 0 520 280"
      role="img"
      aria-label="Illustration of a bus on a route"
    >
      <path
        className="au-ill-route"
        d="M16 54 C 130 12, 250 86, 360 44 S 480 30, 506 52"
      />
      <circle className="au-ill-stop" cx="16" cy="54" r="6" />
      <circle className="au-ill-stop" cx="262" cy="64" r="6" />
      <circle className="au-ill-end" cx="506" cy="52" r="6" />
      <line className="au-ill-ground" x1="0" y1="252" x2="520" y2="252" />
      <line className="au-ill-dash" x1="30" y1="266" x2="110" y2="266" />
      <line className="au-ill-dash" x1="170" y1="266" x2="250" y2="266" />
      <line className="au-ill-dash" x1="310" y1="266" x2="390" y2="266" />
      <rect
        className="au-ill-body"
        x="60"
        y="80"
        width="400"
        height="144"
        rx="22"
      />
      <rect
        className="au-ill-roof"
        x="60"
        y="80"
        width="400"
        height="18"
        rx="9"
      />
      {[84, 148, 212, 276, 340].map((x) => (
        <rect
          key={x}
          className="au-ill-window"
          x={x}
          y="112"
          width="52"
          height="48"
          rx="8"
        />
      ))}
      <path
        className="au-ill-window"
        d="M404 112h30a10 10 0 0 1 10 10v38h-40z"
      />
      <rect className="au-ill-stripe" x="60" y="176" width="400" height="10" />
      <circle className="au-ill-light" cx="448" cy="202" r="8" />
      <circle className="au-ill-wheel" cx="140" cy="226" r="30" />
      <circle className="au-ill-hub" cx="140" cy="226" r="13" />
      <circle className="au-ill-wheel" cx="380" cy="226" r="30" />
      <circle className="au-ill-hub" cx="380" cy="226" r="13" />
    </svg>
  );
}

const POINTS = [
  { icon: "shield", text: "Role-based access, enforced by the server" },
  { icon: "clock", text: "An audit trail of important changes" },
  { icon: "bus", text: "Works on desktop, tablet and mobile" },
];

// Shared by the Login and Register pages.
export default function AuthLayout({ title, subtitle, children, footer }) {
  const mainRef = useRef(null);

  function skipToForm(event) {
    event.preventDefault();
    mainRef.current?.focus();
  }

  return (
    <div className="au">
      <a className="au-skip" href="#au-main" onClick={skipToForm}>
        Skip to the form
      </a>

      <aside className="au-brand-panel">
        <div className="au-brand">
          <BrandLogo prefix="au" />
        </div>

        <div className="au-brand-copy">
          <p className="au-headline">
            Keep every bus, driver and route in step.
          </p>
          <p className="au-brand-lead">
            One place to coordinate your fleet, drivers, routes and schedules.
          </p>
        </div>

        <BusIllustration />

        <ul className="au-points" role="list">
          {POINTS.map((point) => (
            <li key={point.text}>
              <Icon name={point.icon} size={16} />
              {point.text}
            </li>
          ))}
        </ul>
      </aside>

      <main className="au-main" id="au-main" tabIndex={-1} ref={mainRef}>
        <div className="au-card">
          <h1 className="au-title">{title}</h1>
          {subtitle && <p className="au-sub">{subtitle}</p>}
          {children}
        </div>
        {footer && <p className="au-foot">{footer}</p>}
      </main>
    </div>
  );
}
