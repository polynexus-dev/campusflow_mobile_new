export interface BusStop {
  name: string;
  lat: number;
  lng: number;
  expected: number;
  boarded: number;
  absent: number;
}

export interface BusPassenger {
  user_id: number;
  name: string;
  role: string;
  boarding_stop: string;
  boarded_today: boolean;
  balance_fee: number | null;
  fee_status: "pending" | "paid" | "payroll_deduction";
  qr_token?: string;
}

export interface DriverDashboardData {
  route_id: number;
  route_name: string;
  qr_token: string;
  expected_total: number;
  boarded_total: number;
  absent_total: number;
  stops: BusStop[];
  passengers: BusPassenger[];
  total_pending_bus_dues: number;
}

export interface TripStats {
  trips_this_week: number;
  distance_this_week_km: number;
  trips_this_month: number;
  distance_this_month_km: number;
}

export interface LiveBusData {
  driver_id: string;
  driver_name: string;
  lat: number;
  lng: number;
  distance_km: number;
  route: {
    id: number;
    name: string;
    stops: { name: string; lat: number; lng: number }[];
  } | null;
  last_seen: string;
  // False for the placeholder the backend returns (parked at the first stop)
  // when no driver is broadcasting. Only a live bus should get an ETA.
  is_live?: boolean;
}

export interface StartTripResponse {
  trip_id: number;
  started_at: string;
}

export interface EndTripResponse {
  trip_id: number;
  ended_at: string;
  distance_km: number;
  expected_count?: number;
  boarded_count?: number;
  missing_count?: number;
}

export interface MissingStudent {
  student_id: number;
  name: string;
  class_label?: string;
  stop_name?: string;
  parent_phone?: string;
}

export interface TripSummaryData {
  trip_id: number;
  route_name: string;
  trip_type: string;
  started_at: string;
  ended_at: string;
  expected_count: number;
  boarded_count: number;
  missing_count: number;
  missing_students: MissingStudent[];
}

export type ScanDirection = "board" | "alight";

export type ScanResultStatus =
  | "boarded"
  | "alighted"
  | "already_scanned"
  | "no_authorized_pickup"
  | "wrong_route"
  | "not_subscribed"
  | "unreadable";

export interface ScanStudentPayload {
  trip_id: number;
  student_qr_token: string;
  direction: ScanDirection;
  stop_name?: string;
  authorized_pickup_confirmed?: boolean;
}

export interface ScanStudentResponse {
  status: ScanResultStatus;
  message: string;
  student_name?: string;
  class_label?: string;
  stop_name?: string;
  subscribed_route?: string;
}

export interface OfflineScanItem {
  id: string;
  payload: ScanStudentPayload;
  queued_at: string;
}

export interface BusGeofenceAlert {
  type: "bus_geofence_alert";
  route_id: number;
  route_name: string;
  stop_name: string;
  distance_metres: number;
  message: string;
}

export interface LocationAckMessage {
  type: "location_ack";
  driver_id: string;
  driver_name: string;
  lat: number;
  lng: number;
  distance_km: number;
}
