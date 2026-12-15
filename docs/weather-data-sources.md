# Apokolips Global Weather Intelligence — Data Sources

This page is a static frontend. It does not claim that all twelve requested layers are global live raster feeds.

## Integrated in the first release

| Layer | Provider | Integration | Important limitation |
|---|---|---|---|
| Satellite Visible | NASA GIBS / MODIS Terra | WMTS raster tiles | Daily near-real-time observation; not live video |
| Infrared | NASA GIBS / MODIS Terra Band 31 daytime brightness temperature | WMTS raster tiles | Day product and polar-orbiting coverage; not continuous geostationary imagery |
| Water Vapor | NASA GIBS / MODIS Terra 5 km daytime water vapour | WMTS raster tiles | Day product; observation gaps and latency apply |
| Rainfall | RainViewer Weather Maps API | Global composite radar raster tiles, latest past frame | Radar coverage varies; transparent regions are not proof of dry weather. Free tier is for personal/educational use and attribution is required. Open-Meteo point rainfall remains available in the inspector. |
| Wind | Open-Meteo weather models | Adaptive grid of model samples over visible map plus point sample | Model estimate, not direct satellite observation; grid is sampled, not a continuous analysis field. |
| Temperature | Open-Meteo weather models | Adaptive grid of 2 m temperature samples over visible map plus point sample | Sampled model values, not a continuous analysis field. |
| Pressure | Open-Meteo weather models | Adaptive grid of mean sea-level pressure samples over visible map plus point sample | Sampled model values, not a continuous analysis field. |
| Ocean | Open-Meteo Marine | Point sample on map click | Marine model coverage/variables depend on location |
| Cyclones | GDACS RSS | RSS parsing and coordinate markers when supplied | Feed may be unavailable cross-origin; confirm official advisories |

## Planned integrations (not represented as live overlays yet)

- Cloud Motion: derive vectors from time-sequenced geostationary imagery (e.g. Himawari for Asia-Pacific, GOES for Americas, Meteosat for Europe/Africa) using optical flow. Do not label as measured wind.
- Lightning: regional observations from GOES GLM and EUMETSAT MTG LI. There is no single free, uniform, global real-time lightning feed.
- Weather Alerts: ingest GDACS plus official national meteorological CAP/RSS feeds. GDACS is not a substitute for national warnings.
- Global rainfall forecast raster: NASA GPM IMERG products require a proper raster/NetCDF processing path before browser display. Recent observed radar is integrated through RainViewer, but its radar coverage is uneven.
- Global wind, temperature and pressure rasters: process NOAA GFS or ECMWF Open Data GRIB files into tiles. ECMWF Open Data redistribution must follow its CC BY 4.0 attribution requirements and selected-product availability.

## Free-use and licensing notes

- NASA GIBS is publicly accessible; check the underlying dataset's notices and provide NASA/Earthdata attribution.
- Open-Meteo's free API is for non-commercial use and requires attribution. A commercial Apokolips deployment must not rely on the free endpoint without a suitable license.
- GDACS feeds should be attributed to GDACS and checked against the provider's current API/feed terms.
- OpenStreetMap standard tile servers have a usage policy. This site uses the public raster tile endpoint for a lightweight initial map; do not treat it as unlimited free tile hosting. For substantial traffic, use a compliant tile provider or self-hosted tiles.
- No API keys or paid services are configured in this first release.

## Operational truthfulness

All timestamps are UTC. The app labels model estimates as model estimates, distinguishes point samples from map overlays, and does not synthesize cloud-motion vectors or lightning detections. Weather data is informational and must not be used as the sole source for emergency decisions.

## Useful references

- NASA GIBS API: https://nasa-gibs.github.io/gibs-api-docs/
- NASA GIBS visualizations: https://nasa-gibs.github.io/gibs-api-docs/available-visualizations/
- Open-Meteo terms: https://open-meteo.com/en/terms
- Open-Meteo marine API: https://open-meteo.com/en/docs/marine-weather-api
- RainViewer Weather Maps API: https://www.rainviewer.com/api.html
- GDACS: https://www.gdacs.org/
- NOAA GFS: https://www.ncei.noaa.gov/products/weather-climate-models/global-forecast
- ECMWF Open Data: https://www.ecmwf.int/en/forecasts/datasets/open-data
- OpenStreetMap tile usage policy: https://operations.osmfoundation.org/policies/tiles/
