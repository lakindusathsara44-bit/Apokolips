# Global Weather Map — Data Sources

<!-- CI smoke-test snapshot for public Himawari-9 and global wind tile integration. -->

This page uses public weather and Earth-observation services. Each layer is labelled as an observation, radar composite, or numerical forecast; these are not interchangeable.

## Integrated map layers

| Layer | Provider | Map integration | Coverage and limitations |
|---|---|---|---|
| Satellite Visible | JMA Himawari-9 AHI via NOAA Open Data, delivered by ExpTech | True-colour XYZ WebP tiles; 10-minute scenes with timeline and playback | Himawari geostationary Earth disk, covering Asia-Pacific including Sri Lanka. Transparent outside the disk. Satellite observation, not a forecast. |
| Infrared | JMA Himawari-9 AHI channel 13 via ExpTech | Day/night infrared XYZ tiles with selectable scenes | Thermal infrared imagery. The JMA colour style is a visualization of brightness temperature, not a direct surface thermometer. |
| Water Vapor | JMA Himawari-9 AHI channel 8 derived layer via ExpTech | XYZ tiles with selectable scenes | Upper-level atmospheric water vapour imagery; not a direct rainfall measurement. |
| Cloud Top | NOAA cloud-top temperature retrieval via Himawari-9 / ExpTech | Hourly derived XYZ tiles | Retrieved cloud-top product; not a direct thermometer measurement at every cloud pixel. |
| Rainfall | RainViewer Weather Maps API | Recent past radar tiles with timeline playback | Past radar only (2 hours, 10-minute steps where available). Coverage depends on participating ground radar networks; transparent areas mean no radar coverage, not necessarily dry weather. Free use is limited to personal/educational/small community projects with attribution. |
| Wind | NOAA GFS / ECMWF open data via ExpTech | Native global XYZ WebP wind-speed tiles; selectable model (GFS/ECMWF) and forecast valid-time timeline | 0.25° model grid. Forecast, not observation. GFS and ECMWF have different run cycles and valid-time intervals. |
| Temperature | Open-Meteo best-match forecast model | Interpolated raster generated from visible-map coordinate samples | Forecast-model estimate. Smooth rendering does not create additional source resolution; not a native provider tile. |
| Pressure | Open-Meteo best-match forecast model | Interpolated raster generated from visible-map coordinate samples | Forecast-model estimate. Smooth rendering does not create additional source resolution; not a native provider tile. |
| Ocean | Open-Meteo Marine | Point sample at selected map coordinates | Marine model coverage and available variables vary by location. |
| Cyclones | GDACS Events API, RSS fallback | Event markers from returned event coordinates | Depends on GDACS event availability and feed connectivity. Confirm with national meteorological authorities. |

## Free public services and documentation

- ExpTech map tiles: https://exptech.dev/en/docs/api/tiles/
- ExpTech Himawari-9 satellite tiles: https://exptech.dev/en/docs/api/tiles/satellite/
- ExpTech NOAA GFS / ECMWF wind tiles: https://exptech.dev/en/docs/api/tiles/wind/
- RainViewer Weather Maps API: https://www.rainviewer.com/api.html
- Open-Meteo API and terms: https://open-meteo.com/
- NASA GIBS imagery services (additional daily imagery products): https://nasa-gibs.github.io/gibs-api-docs/
- JMA Himawari real-time imagery and regional coverage: https://www.data.jma.go.jp/mscweb/data/himawari/
- GDACS: https://www.gdacs.org/

## Attribution and usage

- Himawari satellite layers: credit **JMA Himawari-9 via NOAA Open Data** and **ExpTech Studio (exptech.dev)**. Do not imply NOAA/JMA endorsement. Follow upstream JMA/NOAA terms.
- Wind GFS layer: credit **NOAA GFS** and **ExpTech Studio (exptech.dev)**.
- Wind ECMWF layer: credit **ECMWF Open Data (CC BY 4.0)**, indicate the data is processed, and credit **ExpTech Studio (exptech.dev)**.
- RainViewer: visible attribution link to RainViewer is required. Its public API is intended for personal, educational and small-scale community use; there is no uptime guarantee.
- Open-Meteo: attribute Open-Meteo. Its free endpoint is intended for non-commercial use and subject to fair-use limits.
- NASA GIBS: acknowledge NASA GIBS / NASA Earth Science Data and Information System and follow underlying product notices.
- OpenStreetMap: display © OpenStreetMap contributors and comply with its tile usage policy.

## Layers not represented as global live data

- Cloud Motion: not yet calculated. It requires processing consecutive geostationary images into optical-flow vectors; no vectors are fabricated.
- Lightning: no single free public service provides uniform real-time global lightning coverage. Regional feeds need separate integrations.
- Weather Alerts: GDACS is not a replacement for national warnings. National CAP/RSS alert sources need to be integrated per country.
- Global precipitation forecast: RainViewer's free public weather-map API now provides past radar frames only. It must not be described as a global forecast or nowcast.

## Operational notes

- Satellite and wind tile lists are fetched dynamically. Only timestamps returned by the provider are used; stale or guessed timestamps are never constructed.
- Satellite scenes are available approximately every 10 minutes. ExpTech's documented retention is approximately 48 hours on its Tainan node and 24 hours on its Tokyo node.
- The ExpTech API does not require a token for these map tile endpoints and documents CORS support. The frontend tries its Tainan node first and Tokyo as a fallback.
- Forecast values and observations are labelled separately. This map is informational and must not be the sole source for emergency decisions.
