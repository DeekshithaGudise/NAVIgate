# NAVigate PWA and offline mode

## What is cached

- The web app manifest and application shell are installed as a Progressive Web App.
- The service worker caches the app shell, built JS/CSS assets, and same-origin uploaded floorplan requests.
- Published location navigation graphs and destination indexes are stored in IndexedDB.
- Location/building/floor options are cached so the issue form can still be prepared offline.
- Use **Save map offline** in the navigation map header to store a location's graph, destinations, and referenced raster/vector floorplan images on this device.
- The map image viewer is separate from the graph view. It does not pretend the uploaded image is geometrically aligned to the routing graph.

## Offline navigation

Search uses cached destination indexes. Route calculation uses the existing local routing engine against the saved published graph, including accessibility preferences and blocked connections represented in that graph. A saved graph is a snapshot; it cannot know about closures or map changes made after the last successful refresh.

The map header identifies an offline copy and shows its saved time. When a newer published graph version is fetched, the previous floorplan image cache is invalidated and refreshed from the latest destination index. If an image was not downloaded successfully, the floorplan viewer explains that it is unavailable offline.

## Issue reports

When the issue endpoint cannot be reached, the report and optional photo are stored in IndexedDB on the device. The app registers Background Sync (navigate-issue-reports) where the browser supports it and also flushes the queue when connectivity returns or the app is opened online. Reports remain queued if the server rejects or cannot receive them. The sidebar shows the number of pending reports.

## Install and verify locally

Service workers require HTTPS or localhost and are registered in production builds. Run:

```powershell
npm install
npm run typecheck
npm run build
npm run preview
```

Open the preview URL in a supported browser, load NAVigate while online, select a real location and destination, then use **Save map offline**. Install from the browser's install UI when offered. After the map is saved, use browser developer tools to switch to Offline and reload. Verify destination search, manual start selection, route calculation, floor switching, and the separate floorplan view. Submit an issue while offline, return online, and confirm it is delivered once and the pending count clears.

## Important limitations

- A first visit still needs connectivity to download the application and map data.
- Offline routing is limited to maps explicitly saved or previously cached on this device. It is not live data.
- GPS is unavailable or unreliable indoors and is not simulated. No live indoor positioning is claimed; BLE/Wi-Fi/UWB requires venue infrastructure and a configured provider.
- Background Sync is browser-dependent. The app's online-event/startup retry is the fallback while the app is open.
- Browser storage may be evicted by the operating system or user. Users should periodically reconnect and refresh important maps.
- The offline fallback page is used when the app shell itself cannot be loaded.