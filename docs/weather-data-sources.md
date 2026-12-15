# Apokolips Global Weather Intelligence — Data Sources

This page is a static frontend. It does not claim that all twelve requested layers are global live raster feeds.

## Integrated in the first release

| Layer | Provider | Integration | Important limitation |
|---|---|---|---|
| Cloud Top | NOAA cloud-top temperature retrieval via Himawari-9 / ExpTech | Dynamic XYZ WebP tiles, hourly derived product | Modelled/retrieved cloud-top product, not a direct thermometer measurement at every cloud pixel. |\n| Satellite Visible | JMA Himawari-9 AHI via NOAA Open Data, delivered by ExpTech | Dynamic XYZ WebP raster tiles, 10-minute scene list and playback | Geostationary Earth-disk coverage; transparent outside the satellite view; observation imagery, not a forecast. Requires attribution to JMA, NOAA and ExpTech. |
| Infrared | JMA Himawari-9 AHI channel 13 | Dynamic XYZ WebP tiles with selectable scenes | Infrared channel 13, day and night; display style follows ExpTech's JMA colour scale. |
| Water Vapor | JMA Himawari-9 AHI derived `watervapor` layer | Dynamic XYZ WebP tiles with selectable scenes | Geostationary observation; derived from AHI channel 8. |
| Rainfall | RainViewer Weather Maps API | Selectable and animated historical radar frames (past 2 hours, 10-minute intervals where available) | Past radar only; coverage varies and transparent regions are not proof of dry weather. The public API is for personal/educational use and requires attribution. No nowcast is supplied by this endpoint. |
| Wind | NOAA GFS / ECMWF open data, delivered by ExpTech | Native global XYZ WebP forecast tiles; selectable model and valid-time timeline | 0.25° model grid; forecast, not observation. GFS and ECMWF have different update cycles and forecast time steps. Attribution required. |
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
- Himawari-9 geostationary satellite: integrated via ExpTech's public no-token tile API, using JMA AHI data from NOAA Open Data. The API publishes 10-minute imagery scenes and 20 derived products. Use the listed timestamps only; the service retains about 48 hours on TNN-1 and 24 hours on TYO-1. Attribute JMA Himawari-9 via NOAA Open Data and ExpTech Studio; follow upstream JMA/NOAA terms.
- Native global wind: integrated via ExpTech public tile API, serving NOAA GFS and ECMWF open-data 10 m wind forecasts on a 0.25° grid. Forecast cycle and valid time must both match the API's time-list entry. These are forecasts, not observations.

## Free-use and licensing notes

- NASA GIBS remains a public fallback/reference for daily polar-orbiting satellite imagery; check the underlying dataset's notices and provide NASA/Earthdata attribution.
- ExpTech satellite and wind map tiles are public and require no API token. Attribution: JMA Himawari-9 via NOAA Open Data, NOAA GFS or ECMWF Open Data, and ExpTech Studio (exptech.dev), as applicable.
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
- ExpTech Map Tiles: https://exptech.dev/en/docs/api/tiles/\n- ExpTech Himawari-9 satellite tiles: https://exptech.dev/en/docs/api/tiles/satellite/\n- ExpTech NOAA GFS / ECMWF wind tiles: https://exptech.dev/en/docs/api/tiles/wind/\n- RainViewer Weather Maps API: https://www.rainviewer.com/api.html
- GDACS: https://www.gdacs.org/
- NOAA GFS: https://www.ncei.noaa.gov/products/weather-climate-models/global-forecast
- ECMWF Open Data: https://www.ecmwf.int/en/forecasts/datasets/open-data
- OpenStreetMap tile usage policy: https://operations.osmfoundation.org/policies/tiles/
