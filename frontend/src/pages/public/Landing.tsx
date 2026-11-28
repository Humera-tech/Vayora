
import React, { useState } from "react";
import "./Landing.css";

const Landing: React.FC = () => {
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <main className="vayora-page" id="home">

      {/* HERO SECTION */}
      <section className="vayora-hero">

        <img
          className="hero-background"
          src="/background%20light.png"
          alt="Delhi skyline"
        />
        <div className="hero-shade"></div>

        {/* NAVIGATION */}
        <nav className="vayora-nav">
          <a href="#home" className="brand" onClick={closeMenu}>
            <span className="brand-mark">V</span>
            <span>VAYORA</span>
          </a>

          <button
            className="mobile-menu-button"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
          >
            <span></span>
            <span></span>
            <span></span>
          </button>

          <div className={`nav-links ${menuOpen ? "nav-open" : ""}`}>
            <a href="#about" onClick={closeMenu}>About</a>
            <a href="#features" onClick={closeMenu}>Features</a>
            <a href="#process" onClick={closeMenu}>How it works</a>
            <a href="#insights" onClick={closeMenu}>Insights</a>
            <a href="#insights" className="nav-cta" onClick={closeMenu}>
              Explore Vayora <span>↗</span>
            </a>
          </div>
        </nav>

        {/* HERO CONTENT */}
        <div className="hero-content">
          <div className="hero-eyebrow">
            <span className="eyebrow-line"></span>
            INTELLIGENCE FOR THE AIR WE BREATHE
          </div>

          <h1>
            Know your air.
            <br />
            <span>Before you breathe it.</span>
          </h1>

          <p className="hero-description">
            Beyond today's AQI. Discover what tomorrow's air could look
            like with neighbourhood-level forecasts, early warnings and
            insights that help you make informed decisions.
          </p>

          <div className="hero-actions">
            <a href="#features" className="primary-button">
              Explore air intelligence <span>↗</span>
            </a>
            <a href="#about" className="text-button">
              Discover Vayora <span>↓</span>
            </a>
          </div>

          <div className="hero-bottom-note">
            <span className="status-dot"></span>
            BUILT FOR A MORE BREATHABLE TOMORROW
          </div>
        </div>

        <div className="hero-index">
          <span>01</span>
          <span className="index-line"></span>
          <span>DELHI / INDIA</span>
        </div>

        <a href="#about" className="scroll-indicator">
          <span>SCROLL TO DISCOVER</span>
          <span className="scroll-line"></span>
        </a>
      </section>

      {/* ABOUT SECTION */}
      <section className="intro-section" id="about">
        <div className="section-kicker">
          <span>01 / THE VAYORA APPROACH</span>
          <span className="kicker-line"></span>
          <span>SEE BEYOND TODAY</span>
        </div>

        <div className="intro-grid">
          <h2>
            The air changes.
            <br />
            <em>Awareness should too.</em>
          </h2>

          <div className="intro-copy">
            <p>
              Air quality is not the same across an entire city.
              Your neighbourhood, your surroundings and the weather
              all influence the air you breathe.
            </p>
            <p>
              Vayora aims to turn air-quality data into neighbourhood-level
              forecasts, meaningful warnings and practical decisions.
            </p>
            <a href="#features" className="underlined-link">
              Explore our approach <span>↗</span>
            </a>
          </div>
        </div>

        <div className="intro-stat-row">
          <div className="intro-stat">
            <strong>250</strong>
            <span>DELHI MCD WARDS</span>
          </div>
          <div className="intro-stat">
            <strong>72<span>H</span></strong>
            <span>FORECAST HORIZON</span>
          </div>
          <div className="intro-stat">
            <strong>01</strong>
            <span>MORE INFORMED CITY</span>
          </div>
        </div>

        <p className="data-note">
          Platform targets and planned coverage. Not live operational statistics.
        </p>
      </section>

      {/* FEATURES SECTION */}
      <section className="features-section" id="features">
        <div className="section-kicker">
          <span>02 / WHAT WE OFFER</span>
          <span className="kicker-line"></span>
          <span>INTELLIGENCE WITH PURPOSE</span>
        </div>

        <div className="section-heading-row">
          <h2>
            More than a number.
            <br />
            <em>A clearer picture.</em>
          </h2>
          <p>
            From predicting neighbourhood air quality to understanding
            what actions to take, Vayora brings environmental intelligence
            closer to everyday life.
          </p>
        </div>

        <div className="feature-grid">
          <article className="feature-card">
            <span className="feature-number">01 / FORECAST</span>
            <span className="feature-symbol">◌</span>
            <div>
              <span className="feature-label">LOOK AHEAD</span>
              <h3>Predictive Air Intelligence</h3>
              <p>
                Explore hourly air-quality forecasts and understand
                how conditions may change over the next 72 hours.
              </p>
            </div>
            <span className="feature-arrow">↗</span>
          </article>

          <article className="feature-card">
            <span className="feature-number">02 / LOCATION</span>
            <span className="feature-symbol">⌖</span>
            <div>
              <span className="feature-label">THINK LOCAL</span>
              <h3>Ward-Level Mapping</h3>
              <p>
                Explore air-quality patterns across Delhi's 250 MCD
                wards instead of relying only on a citywide reading.
              </p>
            </div>
            <span className="feature-arrow">↗</span>
          </article>

          <article className="feature-card">
            <span className="feature-number">03 / EARLY WARNING</span>
            <span className="feature-symbol">⌁</span>
            <div>
              <span className="feature-label">STAY PREPARED</span>
              <h3>Probability-Based Alerts</h3>
              <p>
                Understand the likelihood of air quality entering
                unhealthy categories and prepare ahead of time.
              </p>
            </div>
            <span className="feature-arrow">↗</span>
          </article>

          <article className="feature-card">
            <span className="feature-number">04 / ACTION</span>
            <span className="feature-symbol">↗</span>
            <div>
              <span className="feature-label">MAKE INFORMED CHOICES</span>
              <h3>Personalised Recommendations</h3>
              <p>
                Get practical guidance for citizens, commuters,
                schools and other communities.
              </p>
            </div>
            <span className="feature-arrow">↗</span>
          </article>
        </div>
      </section>

      {/* FORECAST SECTION */}
      <section className="forecast-section" id="insights">
        <div className="forecast-copy">
          <div className="section-kicker">
            <span>03 / AIR QUALITY SNAPSHOT</span>
            <span className="kicker-line"></span>
          </div>

          <h2>
            Understand the air.
            <br />
            <em>Anticipate what's next.</em>
          </h2>

          <p>
            A preview of how Vayora presents air-quality information.
            The dashboard will bring forecasts, local conditions
            and useful insights together.
          </p>

          <a href="#process" className="underlined-link">
            Discover how it works <span>↗</span>
          </a>
        </div>

        <div className="aqi-preview">
          <div className="preview-top">
            <div>
              <span className="preview-label">ILLUSTRATIVE PREVIEW</span>
              <h3>Delhi, India</h3>
            </div>
            <span className="preview-location">DEMO DATA</span>
          </div>

          <div className="aqi-main">
            <div>
              <span className="preview-label">AIR QUALITY INDEX</span>
              <div className="aqi-number">286</div>
              <span className="aqi-category">POOR</span>
            </div>
            <div className="aqi-ring">
              <div className="ring-inner">
                <span>AQI</span>
                <strong>286</strong>
              </div>
            </div>
          </div>

          <div className="aqi-divider"></div>

          <div className="preview-details">
            <div>
              <span>LOCATION</span>
              <strong>Delhi</strong>
            </div>
            <div>
              <span>FORECAST</span>
              <strong>72 Hours</strong>
            </div>
            <div>
              <span>PLATFORM</span>
              <strong>Vayora</strong>
            </div>
          </div>

          <div className="preview-disclaimer">
            Illustrative interface preview. AQI value is not a live reading.
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="process-section" id="process">
        <div className="section-kicker">
          <span>04 / THE PROCESS</span>
          <span className="kicker-line"></span>
          <span>FROM DATA TO DECISIONS</span>
        </div>

        <div className="section-heading-row">
          <h2>
            Turning information
            <br />
            <em>into foresight.</em>
          </h2>
          <p>
            Vayora's planned workflow combines environmental data,
            forecasting models and location-based insights.
          </p>
        </div>

        <div className="process-grid">
          <article className="process-item">
            <span>01</span>
            <div className="process-icon">⌁</div>
            <h3>Collect</h3>
            <p>Gather air-quality, weather and environmental information.</p>
          </article>

          <article className="process-item">
            <span>02</span>
            <div className="process-icon">◈</div>
            <h3>Analyse</h3>
            <p>Process the data to identify patterns and local conditions.</p>
          </article>

          <article className="process-item">
            <span>03</span>
            <div className="process-icon">◌</div>
            <h3>Forecast</h3>
            <p>Estimate future air quality and potential risk levels.</p>
          </article>

          <article className="process-item">
            <span>04</span>
            <div className="process-icon">↗</div>
            <h3>Act</h3>
            <p>Translate insights into timely warnings and useful guidance.</p>
          </article>
        </div>
      </section>

      {/* TRUST SECTION */}
      <section className="trust-section">
        <div className="trust-content">
          <div className="section-kicker">
            <span>05 / TRANSPARENCY</span>
            <span className="kicker-line"></span>
          </div>

          <h2>
            Predictions need
            <br />
            <em>to earn trust.</em>
          </h2>

          <p>
            Forecasts are useful only when people can understand
            how reliable they are. Vayora plans to compare predicted
            air quality with actual observations and communicate
            uncertainty clearly.
          </p>

          <div className="trust-points">
            <span>↗ Forecast versus actual readings</span>
            <span>↗ Confidence-aware estimates</span>
            <span>↗ Transparent measured and estimated data</span>
          </div>
        </div>

        <div className="trust-visual">
          <div className="trust-orbit orbit-one"></div>
          <div className="trust-orbit orbit-two"></div>
          <div className="trust-center">
            <span>V</span>
            <small>TRUST</small>
          </div>
          <span className="orbit-caption">
            CLARITY / ACCOUNTABILITY / AWARENESS
          </span>
        </div>
      </section>

      {/* CLOSING SECTION */}
      <section className="closing-section">
        <div className="closing-kicker">
          <span className="eyebrow-line"></span>
          A BETTER WAY TO SEE THE AIR
          <span className="eyebrow-line"></span>
        </div>

        <h2>
          Tomorrow's air.
          <br />
          <em>Today's awareness.</em>
        </h2>

        <p>Know more. Prepare earlier. Breathe smarter.</p>

        <a href="#home" className="primary-button">
          Back to top <span>↑</span>
        </a>
      </section>

      {/* FOOTER */}
      <footer className="vayora-footer">
        <a href="#home" className="brand">
          <span className="brand-mark">V</span>
          <span>VAYORA</span>
        </a>

        <span className="footer-tagline">
          KNOW YOUR AIR BEFORE YOU BREATHE IT.
        </span>

        <span className="footer-copy">
          © 2026 VAYORA / DELHI, INDIA
        </span>
      </footer>

    </main>
  );
};

export default Landing;
