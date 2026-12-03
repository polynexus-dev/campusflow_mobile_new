export type MapCoordinate = {
  lat: number;
  lng: number;
};

export type StopStatus = "done" | "next" | "upcoming" | "college";

export type MapMode = "driver" | "passenger";

export interface MapStop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  sequence: number;
  status: StopStatus;
  expected?: number;
  boarded?: number;
  waiting?: number;
  isUserBoardingStop?: boolean;
  isCollege?: boolean;
  distanceKm?: number;
  etaMinutes?: number;
}

export interface MapPassenger {
  user_id: number;
  name: string;
  role: string;
  boarding_stop: string;
  boarded_today: boolean;
  fee_status?: "pending" | "paid" | "payroll_deduction";
}

export interface BusLiveLocation {
  lat: number;
  lng: number;
  speedKmh?: number;
  heading?: number;
  isLive?: boolean;
  lastSeen?: string;
}

export interface RouteProgressSummary {
  totalDistanceKm: number;
  coveredDistanceKm: number;
  remainingDistanceKm: number;
  nextStopIndex: number;
  nextStopName: string | null;
  donePolyline: MapCoordinate[];
  aheadPolyline: MapCoordinate[];
  stopsWithStatus: MapStop[];
}
