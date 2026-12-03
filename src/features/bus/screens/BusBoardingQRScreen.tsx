import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Image,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { busApi } from "../services/busApi";
import type { DriverDashboardData } from "../types";

export const BusBoardingQRScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState<DriverDashboardData | null>(null);
  const [qrUri, setQrUri] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadQr = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage(null);
      const dash = await busApi.getDriverDashboard();
      setDashboard(dash);

      if (dash?.route_id) {
        try {
          const uri = await busApi.getRouteQrDataUri(dash.route_id);
          setQrUri(uri);
        } catch {
          setQrUri(null);
          setErrorMessage("Unable to download route QR image.");
        }
      }
    } catch (err: any) {
      setDashboard(null);
      setErrorMessage(
        err?.response?.data?.detail ||
          err?.response?.data?.message ||
          "No active bus route is assigned to your account."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQr();
  }, [loadQr]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={styles.backCircle}
            onPress={() => router.back()}
            activeOpacity={0.75}
            accessibilityLabel="Back"
          >
            <Ionicons name="arrow-back" size={18} color="#1A1C1D" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Bus Boarding QR</Text>
        </View>
        <Text style={styles.routeIdLabel}>
          {dashboard?.route_id ? `Route #${dashboard.route_id}` : ""}
        </Text>
      </View>

      <View style={styles.body}>
        {loading ? (
          <View style={styles.centerCard}>
            <ActivityIndicator size="large" color="#5300B7" />
            <Text style={styles.loadingText}>Loading bus boarding pass...</Text>
          </View>
        ) : !dashboard ? (
          <View style={styles.centerCard}>
            <Text style={styles.errorTitle}>Bus QR Unavailable</Text>
            <Text style={styles.errorSub}>{errorMessage}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={loadQr} activeOpacity={0.85}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.passCard}>
            <View style={styles.passBadge}>
              <Text style={styles.passBadgeText}>STUDENT SELF-BOARDING PASS</Text>
            </View>

            <Text style={styles.routeName}>{dashboard.route_name}</Text>

            <View style={styles.qrFrame}>
              {qrUri ? (
                <Image
                  source={{ uri: qrUri }}
                  style={styles.qrImage}
                  resizeMode="contain"
                />
              ) : (
                <Text style={styles.qrFallbackText}>
                  {errorMessage || "QR image unavailable"}
                </Text>
              )}
            </View>

            <Text style={styles.caption}>
              Show this screen to students when the printed bus door sticker is unreadable.
            </Text>

            <Text style={styles.tokenText} selectable>
              {dashboard.qr_token}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#ECEAEF",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E3E2E4",
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  routeIdLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#4A4455",
  },
  body: {
    flex: 1,
    padding: 16,
    paddingTop: 22,
  },
  centerCard: {
    backgroundColor: "#FAF9FC",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E6E4EB",
    padding: 28,
    alignItems: "center",
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: "#4A4455",
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1C1D",
    marginBottom: 6,
  },
  errorSub: {
    fontSize: 13,
    color: "#4A4455",
    textAlign: "center",
    marginBottom: 14,
  },
  retryBtn: {
    backgroundColor: "#5300B7",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13.5,
  },
  passCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 22,
    alignItems: "center",
  },
  passBadge: {
    backgroundColor: "#F7EDFF",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    marginBottom: 14,
  },
  passBadgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#5300B7",
    letterSpacing: 0.5,
  },
  routeName: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1A1C1D",
    textAlign: "center",
    marginBottom: 18,
  },
  qrFrame: {
    width: 210,
    height: 210,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F4F3F6",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
    marginBottom: 18,
  },
  qrImage: {
    width: "100%",
    height: "100%",
  },
  qrFallbackText: {
    fontSize: 12.5,
    color: "#64748B",
    textAlign: "center",
  },
  caption: {
    fontSize: 12.5,
    color: "#4A4455",
    textAlign: "center",
    lineHeight: 18,
    marginBottom: 12,
    paddingHorizontal: 8,
  },
  tokenText: {
    fontSize: 12.5,
    color: "#4A4455",
    fontFamily: "monospace",
  },
});

export default BusBoardingQRScreen;
