# Virtual Smart Classroom Monitoring System

Software-only Internet of Things (IoT) project that simulates classroom sensors and displays live readings on a web dashboard.

## Group Members

1. Group Leader: Wasseem Haggag — B2105.090056
2. Gamal AlRubaai — B2205.090174
3. Faisal Haffar — B2205.090066

## Project Summary

Frontend campus telemetry dashboard with operator login, multi-classroom profiles, and correlated sensor simulation (temperature, humidity, light, occupancy). Readings refresh every 6 seconds with smooth drift around each room baseline.

## Login

- Username: `ADMIN`
- Password: `ADMIN123`

## Features

- Operator sign-in screen
- Three classroom profiles (A-101, B-204, C-102) with room switcher
- Correlated, room-aware sensor drift (no wild random jumps)
- Live dashboard updates every 6 seconds
- Historical trend chart seeded per room
- Threshold-based alerts and energy recommendations
- Room-specific MQTT topic payload stream
- Mobile-safe layout (notch / home indicator padding)

## Tech Stack (Frontend Demo)

- HTML
- CSS
- JavaScript
- Ready for Netlify static hosting

## Deploy on Netlify

1. Push this repository to GitHub
2. In Netlify: **Add new site → Import an existing project**
3. Select this repository
4. Build settings:
   - Build command: leave empty
   - Publish directory: `/` (site root)
5. Deploy

Or drag and drop the project folder into Netlify Drop.

## Local Preview

Open `index.html` in a browser, or run any static server from the project root:

```bash
npx serve .
```

## Note

Sensor values are generated in the browser for demonstration and presentation. Deploy the site root directly to Netlify.
