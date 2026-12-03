import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { StyleSheet, View, Text, ActivityIndicator } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import type {
  BusLiveLocation,
  MapCoordinate,
  MapMode,
  MapStop,
} from "../types/map.types";

export type OSMMapHandle = {
  centerOnUser: (lat: number, lng: number) => void;
  centerOnBus: () => void;
  zoomToStop: (lat: number, lng: number) => void;
  fitRoute: () => void;
};

export interface OSMMapProps {
  mode: MapMode;
  stops: MapStop[];
  donePolyline?: MapCoordinate[];
  aheadPolyline?: MapCoordinate[];
  busLocation?: BusLiveLocation | null;
  busLabel?: string;
  selectedStopId?: string | null;
  onStopSelect?: (stopId: string) => void;
  onInteractionChange?: (interacting: boolean) => void;
  style?: object;
}

/**
 * Interactive OpenStreetMap + Leaflet WebView component adapted from
 * pench_mobile's OSMMap architecture, supporting both Driver/Conductor
 * route monitoring and Student/Faculty live bus tracking.
 */
const OSMMap = forwardRef<OSMMapHandle, OSMMapProps>(function OSMMap(
  {
    mode,
    stops,
    donePolyline = [],
    aheadPolyline = [],
    busLocation,
    busLabel = "Bus (Live)",
    selectedStopId,
    onStopSelect,
    onInteractionChange,
    style,
  },
  ref
) {
  const webRef = useRef<WebView>(null);
  const [webViewReady, setWebViewReady] = useState(false);

  useImperativeHandle(
    ref,
    () => ({
      centerOnUser: (lat: number, lng: number) => {
        if (!webViewReady || !webRef.current) return;
        webRef.current.injectJavaScript(`
          (function() {
            if (window.centerOnCoord) {
              window.centerOnCoord(${Number(lat)}, ${Number(lng)}, 16);
            }
          })();
          true;
        `);
      },
      centerOnBus: () => {
        if (!webViewReady || !webRef.current || !busLocation) return;
        webRef.current.injectJavaScript(`
          (function() {
            if (window.centerOnCoord) {
              window.centerOnCoord(${Number(busLocation.lat)}, ${Number(busLocation.lng)}, 16);
            }
          })();
          true;
        `);
      },
      zoomToStop: (lat: number, lng: number) => {
        if (!webViewReady || !webRef.current) return;
        webRef.current.injectJavaScript(`
          (function() {
            if (window.zoomToStop) {
              window.zoomToStop(${Number(lat)}, ${Number(lng)});
            }
          })();
          true;
        `);
      },
      fitRoute: () => {
        if (!webViewReady || !webRef.current) return;
        webRef.current.injectJavaScript(`
          (function() {
            if (window.fitAllRoute) {
              window.fitAllRoute();
            }
          })();
          true;
        `);
      },
    }),
    [webViewReady, busLocation]
  );

  // Sync stops & polylines
  useEffect(() => {
    if (!webViewReady || !webRef.current) return;
    const payload = JSON.stringify({
      mode,
      stops,
      donePolyline,
      aheadPolyline,
      selectedStopId: selectedStopId ?? "",
    });
    webRef.current.injectJavaScript(`
      (function() {
        if (window.renderRouteData) {
          window.renderRouteData(${payload});
        }
      })();
      true;
    `);
  }, [webViewReady, mode, stops, donePolyline, aheadPolyline, selectedStopId]);

  // Sync live bus location
  useEffect(() => {
    if (!webViewReady || !webRef.current || !busLocation) return;
    const labelJson = JSON.stringify(busLabel);
    webRef.current.injectJavaScript(`
      (function() {
        if (window.updateBusLocation) {
          window.updateBusLocation(${Number(busLocation.lat)}, ${Number(busLocation.lng)}, ${labelJson});
        }
      })();
      true;
    `);
  }, [webViewReady, busLocation?.lat, busLocation?.lng, busLabel]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === "stop_select" && msg.stopId && onStopSelect) {
        onStopSelect(String(msg.stopId));
      }
    } catch {
      // ignore non-JSON messages
    }
  };

  const html = useMemo(
    () => `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet/dist/leaflet.js"><\/script>
  <style>
    html, body, #map {
      height: 100%;
      width: 100%;
      margin: 0;
      padding: 0;
      overflow: hidden;
      overscroll-behavior: none;
      touch-action: none;
      -webkit-user-select: none;
      user-select: none;
      background: #f1f5f9;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .leaflet-container {
      background: #e5e7eb;
    }
    .stop-node-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      position: relative;
    }
    .stop-circle {
      width: 28px;
      height: 28px;
      border-radius: 999px;
      background: #ffffff;
      border: 2.5px solid #6D28D9;
      color: #1F2937;
      font-size: 11px;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.16);
      transition: transform 0.2s ease;
    }
    .stop-circle.selected {
      transform: scale(1.16);
      box-shadow: 0 0 0 4px rgba(109, 40, 217, 0.18), 0 4px 10px rgba(15, 23, 42, 0.22);
    }
    .stop-circle.done {
      border-color: #059669;
      color: #065F46;
      background: #ECFDF5;
    }
    .stop-circle.next {
      border-color: #92400E;
      color: #78350F;
      background: #FFFBEB;
    }
    .stop-circle.upcoming {
      border-color: #6D28D9;
      color: #4C1D95;
      background: #F5F3FF;
    }
    .stop-circle.college {
      border-color: #111827;
      background: #111827;
      color: #FFFFFF;
    }
    .stop-circle.user-stop {
      border-width: 3px;
      border-color: #5300B7;
      box-shadow: 0 0 0 4px rgba(74, 21, 75, 0.22);
    }
    .stop-pill {
      margin-top: 4px;
      padding: 3px 8px;
      border-radius: 8px;
      font-size: 10px;
      font-weight: 700;
      white-space: nowrap;
      background: #FFFFFF;
      color: #374151;
      border: 1px solid #E5E7EB;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.12);
    }
    .stop-pill.next {
      background: #FFFBEB;
      color: #92400E;
      border-color: #FDE68A;
    }
    .stop-pill.college {
      background: #111827;
      color: #FFFFFF;
      border-color: #111827;
    }
    .stop-pill.user-stop {
      background: #5300B7;
      color: #FFFFFF;
      border-color: #5300B7;
    }
    @keyframes busPulse {
      0% { transform: scale(0.9); opacity: 0.9; }
      70% { transform: scale(1.65); opacity: 0; }
      100% { transform: scale(0.9); opacity: 0; }
    }
    .bus-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      position: relative;
    }
    .bus-pill-label {
      margin-bottom: 5px;
      padding: 4px 10px;
      border-radius: 999px;
      background: #5300B7;
      color: #FFFFFF;
      font-size: 10.5px;
      font-weight: 700;
      white-space: nowrap;
      box-shadow: 0 3px 10px rgba(83, 0, 183, 0.35);
    }
    .bus-dot-outer {
      position: relative;
      width: 24px;
      height: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .bus-dot-pulse {
      position: absolute;
      width: 28px;
      height: 28px;
      border-radius: 999px;
      background: rgba(83, 0, 183, 0.28);
      animation: busPulse 1.8s infinite;
    }
    .bus-dot-core {
      position: relative;
      z-index: 2;
      width: 18px;
      height: 18px;
      border-radius: 999px;
      background: #5300B7;
      border: 3px solid #FFFFFF;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.28);
    }
    .bus-marker-transition {
      transition: transform 0.85s linear;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', {
      zoomControl: false,
      attributionControl: false,
      dragging: true,
      touchZoom: true,
      doubleClickZoom: true,
      scrollWheelZoom: true,
      bounceAtZoomLimits: false
    }).setView([21.1458, 79.0882], 13);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19
    }).addTo(map);

    var stopMarkers = [];
    var doneLine = null;
    var aheadLine = null;
    var busMarker = null;
    var autoCenter = true;
    var hasFittedInitial = false;

    map.on('dragstart', function() {
      autoCenter = false;
    });

    function clearLayers() {
      stopMarkers.forEach(function(m) { map.removeLayer(m); });
      stopMarkers = [];
      if (doneLine) { map.removeLayer(doneLine); doneLine = null; }
      if (aheadLine) { map.removeLayer(aheadLine); aheadLine = null; }
    }

    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    window.renderRouteData = function(payload) {
      clearLayers();
      var stops = payload.stops || [];
      var mode = payload.mode || 'driver';
      var selectedStopId = String(payload.selectedStopId || '');
      var donePts = (payload.donePolyline || []).map(function(p) { return [p.lat, p.lng]; });
      var aheadPts = (payload.aheadPolyline || []).map(function(p) { return [p.lat, p.lng]; });

      if (donePts.length > 1) {
        doneLine = L.polyline(donePts, {
          color: '#059669',
          weight: 5,
          opacity: 0.95,
          lineCap: 'round',
          lineJoin: 'round'
        }).addTo(map);
      }

      if (aheadPts.length > 1) {
        aheadLine = L.polyline(aheadPts, {
          color: '#6D28D9',
          weight: 5,
          opacity: 0.9,
          dashArray: '8, 8',
          lineCap: 'round',
          lineJoin: 'round'
        }).addTo(map);
      }

      var boundsPts = [];
      stops.forEach(function(stop) {
        boundsPts.push([stop.lat, stop.lng]);
        var isSelected = String(stop.id) === selectedStopId;
        var status = stop.status || 'upcoming';

        var circleText = stop.isCollege
          ? 'C'
          : (mode === 'driver' && typeof stop.expected === 'number' && stop.expected > 0
              ? String(stop.expected)
              : String(stop.sequence));

        var pillText = '';
        if (stop.isCollege) {
          pillText = escapeHtml(stop.name);
        } else if (mode === 'driver') {
          if (status === 'done') {
            pillText = escapeHtml(stop.name) + ' · Done';
          } else {
            var waiting = typeof stop.waiting === 'number' ? stop.waiting : 0;
            pillText = escapeHtml(stop.name) + ' · ' + waiting + ' waiting';
          }
        } else {
          pillText = stop.isUserBoardingStop
            ? escapeHtml(stop.name) + ' (Your Stop)'
            : escapeHtml(stop.name);
        }

        var showPill = mode === 'driver' || stop.isUserBoardingStop || stop.isCollege || isSelected;
        var extraCircleCls = (isSelected ? ' selected' : '') + (stop.isUserBoardingStop ? ' user-stop' : '');
        var pillCls = stop.isCollege
          ? 'college'
          : (stop.isUserBoardingStop ? 'user-stop' : status);

        var html = '<div class="stop-node-wrap">' +
          '<div class="stop-circle ' + status + extraCircleCls + '">' + circleText + '</div>' +
          (showPill ? '<div class="stop-pill ' + pillCls + '">' + pillText + '</div>' : '') +
        '</div>';

        var icon = L.divIcon({
          className: '',
          html: html,
          iconSize: [140, 56],
          iconAnchor: [70, 14]
        });

        var marker = L.marker([stop.lat, stop.lng], { icon: icon }).addTo(map);
        marker.on('click', function() {
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'stop_select',
              stopId: stop.id
            }));
          }
        });
        stopMarkers.push(marker);
      });

      if (!hasFittedInitial && boundsPts.length > 0) {
        if (busMarker) boundsPts.push(busMarker.getLatLng());
        if (boundsPts.length === 1) {
          map.setView(boundsPts[0], 15);
        } else {
          map.fitBounds(boundsPts, { padding: [45, 45] });
        }
        hasFittedInitial = true;
      }
    };

    window.updateBusLocation = function(lat, lng, label) {
      if (!lat || !lng) return;
      var pos = [parseFloat(lat), parseFloat(lng)];
      var safeLabel = escapeHtml(label || 'Bus (Live)');
      var busHtml =
        '<div class="bus-wrap">' +
          '<div class="bus-pill-label">' + safeLabel + '</div>' +
          '<div class="bus-dot-outer">' +
            '<div class="bus-dot-pulse"></div>' +
            '<div class="bus-dot-core"></div>' +
          '</div>' +
        '</div>';

      var icon = L.divIcon({
        className: 'bus-marker-transition',
        html: busHtml,
        iconSize: [130, 56],
        iconAnchor: [65, 44]
      });

      if (!busMarker) {
        busMarker = L.marker(pos, { icon: icon, zIndexOffset: 1000 }).addTo(map);
      } else {
        busMarker.setLatLng(pos);
        busMarker.setIcon(icon);
        if (autoCenter) {
          map.panTo(pos, { animate: true, duration: 0.8 });
        }
      }
    };

    window.centerOnCoord = function(lat, lng, zoom) {
      autoCenter = true;
      map.flyTo([lat, lng], zoom || 16, { animate: true, duration: 0.9 });
    };

    window.zoomToStop = function(lat, lng) {
      autoCenter = false;
      map.flyTo([lat, lng], 16, { animate: true, duration: 0.9 });
    };

    window.fitAllRoute = function() {
      autoCenter = false;
      map.invalidateSize();
      var pts = stopMarkers.map(function(m) { return m.getLatLng(); });
      if (busMarker) pts.push(busMarker.getLatLng());
      if (pts.length > 1) {
        map.fitBounds(pts, { padding: [45, 45] });
      } else if (pts.length === 1) {
        map.flyTo(pts[0], 15, { animate: true, duration: 0.8 });
      }
    };
  <\/script>
</body>
</html>`,
    []
  );

  return (
    <View
      style={[styles.container, style]}
      onTouchStart={() => onInteractionChange?.(true)}
      onTouchEnd={() => onInteractionChange?.(false)}
      onTouchCancel={() => onInteractionChange?.(false)}
    >
      <WebView
        ref={webRef}
        originWhitelist={["*"]}
        source={{ html }}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        nestedScrollEnabled
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        onLoad={() => setWebViewReady(true)}
        onMessage={handleMessage}
      />
      {!webViewReady && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="small" color="#5300B7" />
          <Text style={styles.loadingText}>Loading map...</Text>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F1F5F9",
    overflow: "hidden",
  },
  webview: {
    flex: 1,
    backgroundColor: "transparent",
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
    gap: 8,
  },
  loadingText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },
});

export default OSMMap;
