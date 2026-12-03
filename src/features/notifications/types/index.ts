export interface AppNotification {
  id: number;
  title: string;
  body: string;
  category: string;
  data: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}
