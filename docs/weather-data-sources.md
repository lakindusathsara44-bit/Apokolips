# Apokolips Global Weather Intelligence — Data Sources

<!-- CI validation snapshot for the weather-map overlay rebuild. -->

This page is a static frontend. It does not claim that all twelve requested layers are global live raster feeds.

## Integrated in the first release

| Layer | Provider | Integration | Important limitation |
|---|---|---|---|
| Satellite Visible | NASA GIBS / MODIS Terra | WMTS raster tiles | Daily near-real-time observation; not live video |
| Infrared | NASA GIBS / MODIS Terra Band 31 daytime brightness temperature | WMTS raster tiles | Day product and polar-orbiting coverage; not continuous geostationary imagery |
| Water Vapor | NASA GIBS / MODIS Terra 5 km daytime water vapour | WMTS raster tiles | Day product; observation gaps and latency apply |
| Rainfall | RainViewer Weather Maps API | Selectable and animated historical radar frames (past 2 hours, 10-minute intervals where available) | Past radar only; coverage varies and transparent regions are not proof of dry weather. The public API is for personal/educational use and requires attribution. No nowcast is supplied by this endpoint. |
| Wind | Open-Meteo automatic best-match model | 10 × 9 visible-map sample grid, interpolated raster field, plus animated directional particles | Model estimate; raster is spatially interpolated from model samples, not a direct observation or a native provider raster. |
| Temperature | Open-Meteo automatic best-match model | 10 × 9 visible-map sample grid rendered as a smooth interpolated raster, plus point sample | Model estimate; smooth display does not increase the underlying model resolution. |
| Pressure | Open-Meteo automatic best-match model | 10 × 9 visible-map sample grid rendered as a smooth interpolated raster, plus point sample | Model estimate; smooth display does not increase the underlying model resolution. |
| Ocean | Open-Meteo Marine | Point sample on map click | Marine model coverage/variables depend on location |
| Cyclones | GDACS RSS | RSS parsing and coordinate markers when supplied | Feed may be unavailable cross-origin; confirm official advisories |

## Planned integrations (not represented as live overlays yet)

- Cloud Motion: derive vectors from time-sequenced geostationary imagery (e.g. Himawari for Asia-Pacific, GOES for Americas, Meteosat for Europe/Africa) using optical flow. Do not label as measured wind.
- Lightning: regional observations from GOES GLM and EUMETSAT MTG LI. There is no single free, uniform, global real-time lightning feed.
- Weather Alerts: ingest GDACS plus official national meteorological CAP/RSS feeds. GDACS is not a substitute for national warnings.
- Global rainfall forecast raster: NASA GPM IMERG products require a proper raster/NetCDF processing path before browser display. Recent observed radar is integrated through RainViewer, but its radar coverage is uneven.
- Native global wind, temperature and pressure rasters: current smooth fields are interpolated from Open-Meteo point samples for display. For provider-native high-resolution weather tiles, deploy a backend pipeline that ingests NOAA GFS or ECMWF Open Data GRIB files and publishes georeferenced raster tiles. ECMWF Open Data redistribution must follow its CC BY 4.0 attribution requirements and selected-product availability.
- Himawari-9 geostationary satellite: JMA HimawariCloud access is registration-restricted to National Meteorological and Hydrological Services in the coverage area. NOAA's open Himawari-9 archive is a separate cloud data product that requires a processing/tiling pipeline; it is not a drop-in browser tile endpoint. Do not label the current daily MODIS layer as live Himawari imagery.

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
