# Virtual Smart Classroom Monitoring System

Software-only Internet of Things (IoT) project that simulates classroom sensors and displays live readings on a web dashboard.

## Group Members

1. Group Leader: Wasseem Haggag — B2105.090056
2. Gamal AlRubaai — B2205.090174
3. Faisal Haffar — B2205.090066

## Project Summary

This dashboard demonstrates IoT classroom monitoring without physical hardware. Virtual sensor values for temperature, humidity, light level, and occupancy refresh every 3 seconds to simulate MQTT streaming and real-time monitoring.

## Features

- Simulated temperature and humidity monitoring
- Classroom lighting level simulation
- Occupancy detection simulation
- Live dashboard updates every 3 seconds
- Historical trend chart
- Alerts when values leave comfort ranges
- Energy-saving recommendations
- MQTT-style packet log (frontend simulation)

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

Values are randomly generated for demonstration. This frontend version is designed for presentation and Netlify deployment.
