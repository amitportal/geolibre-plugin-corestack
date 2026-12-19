# CoRE Stack Watersheds & Gazetteer Plugin for GeoLibre (`geolibre-corestack`)

Official third-party [GeoLibre](https://github.com/opengeos/GeoLibre) plugin bringing **CoRE Stack** socio-ecological watershed layers, universal **OLC + DIGIPIN + `CS-*`** spatial indexing, and the pan-India 9-script map-view fuzzy gazetteer into any GeoLibre Web or Desktop workspace.

## Features

- **Offline Spatial Codes & `CS-*` Entity Handles:** Resolves CoRE Stack handles (`CS-MWS:<uid>@<OLC>`, `CS-VIL@...`, `CS-TEH@...`, `CS-WB@...`), Open Location Codes (Plus Codes, full & viewport-recovered short), India Post DIGIPIN (`L1`–`L10`), and DD/DMS coordinates completely offline.
- **Pan-India Map-View Gazetteer (`/api/v2/search/`):** Supports `Smart | In View | Nearby | All India` viewport-aware search across villages, micro-watersheds (MWS), tehsils, districts, waterbodies, and 6-digit Indian PIN codes — plus Unicode-safe fuzzy search across loaded GeoLibre vector layers.
- **CoRE Stack Watershed & Socio-Ecological Layers:** 1-click WMS layer loader (`Micro-Watershed Boundaries`, `Surface Waterbodies`, `LULC`, `Drainage Network`, `Terrain & Slope`, `Administrative Boundaries`) organized in a `"CoRE Stack"` layer group, plus a **1-click Vector Layer Location Code Enricher** adding `olc`, `digipin`, and `cs_handle` columns to any loaded vector layer.
- **Strict Credential Origin Isolation:** Optional API keys are saved via GeoLibre's `app.credentials` store (OS keychain on Desktop, scoped browser storage on Web — never in project files) and are **never** attached to untrusted custom hosts loaded from a project file without explicit user approval.
- **Deep Links & AI Assistant Tools:** Supports `?cs_code=` and `?cs_query=` URL parameters and exposes `corestack_resolve_location_code`, `corestack_search_india`, and `corestack_enrich_layer_codes` to GeoLibre's AI Assistant.

## Installation

1. **GeoLibre Marketplace:** Open **Settings → Manage Plugins** and install **CoRE Stack Watersheds & Gazetteer**.
2. **Direct Zip Install:** Download `geolibre-corestack-0.1.0.zip` from [Releases](https://github.com/amitportal/geolibre-plugin-corestack/releases) and load it via **Manage Plugins → Settings → Install from file**.

## Development

```bash
npm install
npm run package:geolibre   # builds geolibre-plugin/dist/* and geolibre-plugin/geolibre-corestack-0.1.0.zip
npm test                   # verifies codes, security, regression vectors, and Node ESM import
```

## License

MIT
