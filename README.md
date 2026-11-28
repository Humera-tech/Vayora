<div align="center">

# 🌫️ Vayora

### Know your air before you breathe it.

**AI-powered, ward-level air-quality forecasting and early-action platform for Delhi**

![Python](https://img.shields.io/badge/Python-3.11-blue?logo=python)
![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?logo=fastapi)
![React](https://img.shields.io/badge/React-Frontend-61DAFB?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-06B6D4?logo=tailwindcss&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet-Maps-199900?logo=leaflet)
![LightGBM](https://img.shields.io/badge/LightGBM-Forecasting-green)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-PostGIS-336791?logo=postgresql)
![License](https://img.shields.io/badge/License-MIT-yellow)

**Problem Statement ID:** 1704 · **Domain:** UrbanTech · **Track:** AI/ML + Data Analytics

</div>

---

## 📌 Table of Contents

- [Problem Statement](#-problem-statement)
- [Our Solution](#-our-solution)
- [Research Gap & What's New](#-research-gap--whats-new)
- [Features](#-features)
- [System Architecture](#-system-architecture)
- [Data Pipeline](#-data-pipeline)
- [ML Forecasting Engine](#-ml-forecasting-engine)
- [Ward-Level Estimation](#-ward-level-estimation)
- [Early-Warning Alert Flow](#-early-warning-alert-flow)
- [Citizen Engagement Flow](#-citizen-engagement-flow)
- [Forecast Evaluation (Trust Meter)](#-forecast-evaluation-trust-meter)
- [Database Schema](#-database-schema)
- [Tech Stack](#-tech-stack)
- [Datasets](#-datasets)
- [Project Structure](#-project-structure)
- [API Endpoints](#-api-endpoints)
- [Getting Started](#-getting-started)
- [Roadmap](#-roadmap)
- [Team](#-team)

---

## 🚨 Problem Statement

Delhi faces prolonged periods of poor air quality, especially during winter. Air quality varies significantly across the city, so **a single citywide AQI figure does not reflect what people actually breathe** in their neighbourhood, school, workplace or daily commute.

Current systems mostly show **today's** AQI. By the time the number is bad, it is too late to act.

> **Goal:** Forecast pollution across Delhi several days ahead, identify high-risk areas, issue timely alerts and give practical recommendations to residents, schools, hospitals and authorities, while openly measuring forecast accuracy.

---

## 💡 Our Solution

**Vayora** turns air-quality monitoring from **reactive** to **predictive and action-oriented**.

| Ordinary AQI app | Vayora |
|---|---|
| "Your AQI is 280. Poor." | "Your ward is at 280 now. There's a **72% chance** it turns **Severe by Thursday**. Here's what your school should do." |
| Station-level only | All **250 MCD wards**, with measured vs estimated values clearly marked |
| One number | Forecast **+ confidence range + probability** |
| No accountability | Public **forecast vs actual** Trust Meter |

---

## 🔍 Research Gap & What's New

Existing public systems in Delhi (CPCB SAMEER, SAFAR, IITM Early Warning System) provide **single-value forecasts at city or station level**, but don't show the public how reliable those forecasts are or what to do about them.

| # | Novelty | What it means |
|---|---|---|
| 1 | **Probability-based alerts** | Alerts fire on the *likelihood* of danger ("72% chance of Severe"), not on one guessed number |
| 2 | **Public Trust Meter** | Every forecast is stored and scored against actual readings; accuracy is shown openly |
| 3 | **Forecast → Action** | Each forecast is turned into audience-specific actions plus a GRAP stage countdown for authorities |
| 4 | **Ward-level coverage with honesty** | AQI estimated for all 250 wards; estimates carry a confidence level based on distance from real stations |

---

## ✨ Features

### Core
| Feature | Description |
|---|---|
| 🔮 **72-Hour AQI Forecast** | Hourly AQI predictions for the next 72 hours with a likely range (e.g. 380, between 340 and 430) |
| 📅 **7-Day Outlook** | Daily AQI trend, clearly marked lower confidence |
| 🗺️ **Ward-Level AQI Map** | All 250 MCD wards on an interactive map, coloured by AQI, with a time slider (now → +72h) |
| ⚠️ **Early Action Alerts** | Probability-based warnings when a ward is likely to enter Very Poor / Severe |
| 🎯 **Audience Action Cards** | Tailored advice for schools, hospitals, commuters, citizens, farmers and administrators |
| 📊 **Trust Meter** | Forecast vs actual comparison with MAE, hit rate and baseline comparison |

### Additional
| Feature | Description |
|---|---|
| 🔥 **Stubble Smoke Tracker** | NASA FIRMS fire counts in Punjab/Haryana + wind direction, so users know when smoke is heading to Delhi |
| 🏛️ **GRAP Countdown** | Predicts when Delhi will reach each GRAP stage so authorities can act early |
| 🚶 **Safer Time & Route** | Best hours to go outside and the lower-exposure route between two points |
| 📸 **Citizen Reporting** | Report garbage burning, construction dust and industrial smoke with photo + location; track status |
| 🆘 **SOS Alert** | Share an urgent location-based alert with trusted contacts |
| 📈 **Seasonal Insights** | Compare years and seasons, find chronic hotspots, see the effect of rainfall |

---

## 🏗️ System Architecture

```mermaid
flowchart TB
    subgraph SRC["📡 Data Sources"]
        A1["CPCB / DPCC<br/>Monitoring Stations"]
        A2["Open-Meteo<br/>Weather + CAMS Forecast"]
        A3["NASA FIRMS<br/>Fire Hotspots"]
        A4["MCD Ward<br/>Boundaries GeoJSON"]
        A5["Citizen Reports"]
    end

    subgraph ING["⚙️ Ingestion Layer"]
        B1["Scheduled Fetchers<br/>hourly cron"]
        B2["Data Cleaning &<br/>Validation"]
    end

    subgraph STORE["🗄️ Storage"]
        C1[("PostgreSQL<br/>+ PostGIS")]
        C2[("Object Storage<br/>photos")]
    end

    subgraph ML["🧠 Intelligence Layer"]
        D1["Feature Engineering"]
        D2["LightGBM Quantile<br/>Forecasting Engine"]
        D3["Spatial Interpolation<br/>to 250 Wards"]
        D4["Risk & Probability<br/>Estimator"]
        D5["Forecast Evaluator<br/>Trust Meter"]
    end

    subgraph APP["🚀 Application Layer"]
        E1["FastAPI Backend"]
        E2["Alert Engine"]
        E3["Recommendation Engine"]
        E4["Route Exposure Service"]
    end

    subgraph UI["💻 Presentation Layer"]
        F1["React Dashboard"]
        F2["Leaflet Map<br/>Ward Layer"]
        F3["Notifications<br/>Web Push / Telegram"]
    end

    A1 & A2 & A3 --> B1 --> B2 --> C1
    A4 --> C1
    A5 --> E1
    E1 --> C2
    C1 --> D1 --> D2 --> D3 --> D4
    D2 --> D5
    C1 --> D5
    D3 & D4 & D5 --> E1
    D4 --> E2 --> E3
    D3 --> E4
    E1 & E2 & E3 & E4 --> F1
    F1 --> F2
    E2 --> F3
```

---

## 🔄 Data Pipeline

```mermaid
flowchart LR
    A["Raw Station Data<br/>15-min / hourly"] --> B["Remove nulls,<br/>negatives, outliers"]
    B --> C["Resample to<br/>hourly"]
    C --> D["Merge with<br/>Weather"]
    D --> E["Merge with<br/>Fire Counts"]
    E --> F["Tag Season<br/>& Rain Day"]
    F --> G["Lag & Rolling<br/>Features"]
    G --> H[("Feature Store")]
```

**Seasonal tagging (Delhi-specific):**

| Season | Months | Key drivers |
|---|---|---|
| Summer | Mar – May | Heat, dust |
| Monsoon | Jun – Sep | Rainfall washout |
| Post-Monsoon | Oct – Nov | Stubble burning, falling wind speed |
| Winter | Dec – Feb | Low temperature, inversion, calm winds |

Rain is stored as a **separate tag** (dry / light / heavy) rather than as a season.

---

## 🧠 ML Forecasting Engine

```mermaid
flowchart TB
    subgraph IN["Input Features"]
        I1["Past AQI / PM2.5 / PM10<br/>lags: 1h, 3h, 6h, 24h, 48h"]
        I2["Weather<br/>temp, humidity, wind speed,<br/>wind direction, boundary layer"]
        I3["CAMS Physical Forecast<br/>PM2.5 next 72h"]
        I4["Stubble Smoke Index<br/>fire count × NW wind"]
        I5["Calendar<br/>hour, weekday, season,<br/>festival, holiday"]
    end

    IN --> M["LightGBM<br/>Quantile Regression"]

    M --> O1["P10<br/>lower bound"]
    M --> O2["P50<br/>median forecast"]
    M --> O3["P90<br/>upper bound"]

    O1 & O2 & O3 --> P["Probability of<br/>Very Poor / Severe"]
```

**Approach:** a hybrid model. The CAMS physical forecast is used as an input, and the ML model learns to correct it with local station data and Delhi-specific signals.

**Validation:** time-based split. Train on past winters and test on the most recent winter (no random shuffling).

**Baselines the model must beat:**
1. Persistence (tomorrow = today)
2. Raw CAMS forecast

---

## 🗺️ Ward-Level Estimation

Delhi has ~40 monitoring stations but **250 MCD wards**. Vayora estimates AQI for wards without a station.

```mermaid
flowchart LR
    A["Station Forecasts<br/>~40 points"] --> B["Spatial Interpolation<br/>IDW / Kriging"]
    C["Ward Centroids<br/>250 wards"] --> B
    D["Local Features<br/>land use, roads, industry"] --> B
    B --> E["Ward AQI Estimate"]
    B --> F["Confidence Score<br/>distance to nearest station"]
    E & F --> G["Map Layer"]
```

| Label | Meaning |
|---|---|
| 🟢 **Measured** | Ward contains a monitoring station |
| 🟡 **Estimated, high confidence** | Station within ~3 km |
| 🟠 **Estimated, low confidence** | Nearest station far away |

---

## ⚠️ Early-Warning Alert Flow

```mermaid
sequenceDiagram
    participant S as Scheduler
    participant F as Forecast Engine
    participant R as Risk Estimator
    participant A as Alert Engine
    participant RE as Recommendation Engine
    participant U as Users

    S->>F: Trigger hourly run
    F->>R: 72h quantile forecasts per ward
    R->>R: P(Very Poor), P(Severe), GRAP stage
    alt Probability ≥ threshold
        R->>A: Risk event (ward, time, probability)
        A->>RE: Request audience actions
        RE-->>A: Action cards
        A->>U: Push / Telegram / Dashboard alert
    else Below threshold
        R-->>S: No alert
    end
```

**AQI categories & GRAP stages used:**

| AQI | Category | GRAP Stage |
|---|---|---|
| 0–50 | Good | – |
| 51–100 | Satisfactory | – |
| 101–200 | Moderate | – |
| 201–300 | Poor | Stage I |
| 301–400 | Very Poor | Stage II |
| 401–450 | Severe | Stage III |
| 450+ | Severe+ | Stage IV |

> GRAP thresholds follow CAQM's notified schedule and are kept configurable.

**Audience Action Cards (examples):**

| Audience | Action |
|---|---|
| 🏫 Schools | Move outdoor sports and assemblies indoors |
| 🏥 Hospitals | Prepare for increased respiratory admissions |
| 🚶 Commuters | Use the lower-exposure route; travel in the cleaner time window |
| 👨‍👩‍👧 Citizens | Limit outdoor activity; use masks; protect children and the elderly |
| 🌾 Farmers (NCR) | Plan field work in cleaner hours; coordinate crop-residue management |
| 🏛️ Administrators | GRAP stage countdown with the wards driving it |

---

## 📸 Citizen Engagement Flow

```mermaid
flowchart LR
    U["Citizen"] --> R["Report Source<br/>photo + location + type"]
    R --> V["Validation<br/>geo-check, duplicates"]
    V --> DB[("Reports DB")]
    DB --> M["Hotspot Map<br/>Layer"]
    DB --> AD["Admin Dashboard"]
    AD --> ST["Status Update<br/>Received → In Progress → Resolved"]
    ST --> U

    U -.-> SOS["🆘 SOS"] -.-> TC["Trusted Contacts<br/>live location + AQI"]
```

Report types: garbage burning · construction dust · industrial emissions · vehicle smoke · other.

---

## 📊 Forecast Evaluation (Trust Meter)

```mermaid
flowchart LR
    A["Forecast Issued<br/>stored with timestamp"] --> B[("Forecast Log")]
    C["Actual Reading<br/>arrives later"] --> D["Match by<br/>station + time"]
    B --> D
    D --> E["Metrics"]
    E --> E1["MAE / RMSE"]
    E --> E2["Category Accuracy"]
    E --> E3["Severe-Day Hit Rate<br/>warned 48h ahead?"]
    E --> E4["Calibration<br/>do 70% forecasts come true 70%?"]
    E --> E5["Skill vs Baseline"]
    E1 & E2 & E3 & E4 & E5 --> F["Public Trust Meter"]
```

---

## 🗄️ Database Schema

```mermaid
erDiagram
    STATION ||--o{ READING : records
    STATION ||--o{ FORECAST : has
    WARD ||--o{ WARD_FORECAST : has
    WARD ||--o{ ALERT : triggers
    WARD ||--o{ REPORT : contains
    USER ||--o{ REPORT : submits
    USER ||--o{ SUBSCRIPTION : has
    WARD ||--o{ SUBSCRIPTION : watched_by
    FORECAST ||--o| EVALUATION : scored_by

    STATION {
        int id PK
        string name
        float lat
        float lon
        int ward_id FK
    }
    READING {
        int id PK
        int station_id FK
        datetime ts
        float pm25
        float pm10
        int aqi
    }
    FORECAST {
        int id PK
        int station_id FK
        datetime issued_at
        datetime target_ts
        float p10
        float p50
        float p90
    }
    WARD {
        int id PK
        string name
        geometry boundary
    }
    WARD_FORECAST {
        int id PK
        int ward_id FK
        datetime target_ts
        float aqi_p50
        float prob_severe
        string confidence
    }
    ALERT {
        int id PK
        int ward_id FK
        datetime target_ts
        string category
        float probability
    }
    REPORT {
        int id PK
        int user_id FK
        int ward_id FK
        string type
        string photo_url
        string status
    }
    USER {
        int id PK
        string name
        string role
    }
    SUBSCRIPTION {
        int id PK
        int user_id FK
        int ward_id FK
    }
    EVALUATION {
        int id PK
        int forecast_id FK
        float actual
        float abs_error
    }
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React + TypeScript + Vite + Tailwind CSS |
| Charts | Recharts |
| Maps | Leaflet (react-leaflet) + OpenStreetMap / CARTO tiles, ward polygons via GeoJSON |
| Backend | FastAPI (Python), SQLAlchemy, Pydantic |
| Database | PostgreSQL + PostGIS extension |
| ML / Forecasting | LightGBM (quantile regression), scikit-learn, pandas, NumPy, joblib |
| Spatial | GeoPandas, Shapely, SciPy (IDW interpolation) |
| Scheduling | APScheduler (hourly data fetch + forecast runs) |
| Notifications | Telegram Bot API, Web Push |
| Routing | OSRM (free routing API) |
| Deployment | Docker, Vercel (frontend), Render / Railway (backend + DB) |

---

## 📂 Datasets

| Purpose | Source |
|---|---|
| Delhi station history (39 stations) | [OpenCity – Delhi Hourly Air Quality Reports](https://data.opencity.in/dataset/delhi-hourly-air-quality-reports) |
| All-India CPCB hourly AQI | [Vonter/india-cpcb-aqi](https://github.com/Vonter/india-cpcb-aqi) |
| Official station data | [CPCB CCR Portal](https://airquality.cpcb.gov.in/ccr/) |
| Pollutants + weather (6 stations) | [Mendeley – Delhi Multi-Site Air-Quality](https://data.mendeley.com/datasets/bzhzr9b64v) |
| Weather history & forecast | [Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api) |
| CAMS air-quality forecast | [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) |
| Farm fire hotspots | [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/) |
| Ward boundaries | Delhi MCD ward GeoJSON (DataMeet / MCD) |
| Live readings | [OpenAQ](https://openaq.org/) / [WAQI](https://aqicn.org/api/) |

**Training window:** 2022 – 2025 (hourly), organised as Year → Season → Date → Station.

---

## 📁 Project Structure

```
vayora/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI entry point
│   │   ├── routers/             # forecast, wards, alerts, reports, trust
│   │   ├── services/            # alert engine, recommendations, routing
│   │   ├── models/              # SQLAlchemy models
│   │   └── core/                # config, db, scheduler
│   └── requirements.txt
├── ml/
│   ├── data/                    # raw / processed (gitignored)
│   ├── ingest/                  # CPCB, Open-Meteo, FIRMS fetchers
│   ├── features/                # feature engineering
│   ├── train.py                 # LightGBM quantile training
│   ├── interpolate.py           # station → ward estimation
│   ├── evaluate.py              # Trust Meter metrics
│   └── notebooks/               # EDA & seasonal analysis
├── frontend/
│   ├── src/
│   │   ├── pages/               # Dashboard.tsx, MapView.tsx, Alerts.tsx, Report.tsx, Trust.tsx
│   │   ├── components/          # WardMap.tsx, ForecastChart.tsx, ActionCard.tsx
│   │   ├── api/                 # typed API client
│   │   └── types/               # shared TypeScript types
│   ├── vite.config.ts
│   ├── tailwind.config.ts
│   └── package.json
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/stations` | List monitoring stations with latest AQI |
| `GET` | `/api/forecast/{station_id}` | 72h quantile forecast for a station |
| `GET` | `/api/wards` | All wards with current AQI and confidence |
| `GET` | `/api/wards/{ward_id}/forecast` | 72h + 7-day forecast for a ward |
| `GET` | `/api/alerts` | Active early-warning alerts |
| `GET` | `/api/recommendations?ward_id=&audience=` | Audience action cards |
| `GET` | `/api/grap` | GRAP stage countdown |
| `GET` | `/api/stubble` | Fire counts & smoke-arrival estimate |
| `GET` | `/api/route?from=&to=` | Route exposure comparison |
| `GET` | `/api/trust` | Forecast vs actual metrics |
| `POST` | `/api/reports` | Submit a pollution-source report |
| `GET` | `/api/reports/{id}` | Track report status |
| `POST` | `/api/sos` | Send SOS to trusted contacts |

---

## 🚀 Getting Started

### Prerequisites
- Python 3.11+
- Node.js 18+
- PostgreSQL 15+ with PostGIS
- API key: NASA FIRMS (free). Leaflet, OpenStreetMap, Open-Meteo and OSRM need no keys.

### 1. Clone
```bash
git clone https://github.com/<your-team>/vayora.git
cd vayora
cp .env.example .env   # add your API keys
```

### 2. Backend
```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

### 3. ML pipeline
```bash
cd ml
python ingest/fetch_all.py      # download station, weather, fire data
python train.py                 # train forecasting model
python evaluate.py              # generate Trust Meter metrics
```

### 4. Frontend
```bash
cd frontend
npm install
npm run dev
```

### Environment variables
```env
DATABASE_URL=postgresql://user:pass@localhost:5432/vayora
FIRMS_MAP_KEY=your_key
TELEGRAM_BOT_TOKEN=your_token
```

---

## 🗓️ Roadmap

- [x] Problem analysis & solution design
- [ ] Data ingestion (CPCB, Open-Meteo, FIRMS)
- [ ] 72h quantile forecasting model
- [ ] Ward-level interpolation
- [ ] Alert engine + action cards
- [ ] Trust Meter
- [ ] Leaflet ward map dashboard
- [ ] Citizen reporting + SOS
- [ ] Stubble Smoke Tracker & GRAP Countdown
- [ ] Safer Time & Route
- [ ] Hindi language support
- [ ] WhatsApp alerts

---

## 👥 Team

| Name | Role |
|---|---|
| Member 1 | ML & Data |
| Member 2 | Backend |
| Member 3 | Frontend |
| Member 4 | Research, Data & Pitch |

---

<div align="center">

**Vayora** doesn't just tell you how polluted the air is.
It tells you **what's coming, where the risk is rising, and what to do before it happens.**

Made with 💙 for Delhi

</div>