export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      bot_score_snapshots: {
        Row: {
          away_name: string
          captured_at: string
          criteria: NonNullable<Json>
          first_seen_at: string
          home_name: string
          kickoff: string | null
          league: string
          live_away_score: number
          live_home_score: number
          live_minute: string
          market_id: string
          match_id: string
          pick: string
          pick_price: number
          pick_won: boolean | null
          question: string
          resolved_at: string | null
          resolved_outcome: string | null
          score: number
          side: string
          slug: string
          verdict: string
        }
        ComputedFields: never
        Insert: {
          away_name: string
          captured_at?: string
          criteria?: NonNullable<Json>
          first_seen_at?: string
          home_name: string
          kickoff?: string | null
          league: string
          live_away_score: number
          live_home_score: number
          live_minute?: string
          market_id: string
          match_id: string
          pick: string
          pick_price: number
          pick_won?: boolean | null
          question: string
          resolved_at?: string | null
          resolved_outcome?: string | null
          score: number
          side: string
          slug: string
          verdict: string
        }
        Update: {
          away_name?: string
          captured_at?: string
          criteria?: NonNullable<Json>
          first_seen_at?: string
          home_name?: string
          kickoff?: string | null
          league?: string
          live_away_score?: number
          live_home_score?: number
          live_minute?: string
          market_id?: string
          match_id?: string
          pick?: string
          pick_price?: number
          pick_won?: boolean | null
          question?: string
          resolved_at?: string | null
          resolved_outcome?: string | null
          score?: number
          side?: string
          slug?: string
          verdict?: string
        }
        Relationships: []
      }
      telegram_alert_deliveries: {
        Row: {
          chat_id: number
          market_id: string
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          chat_id: number
          market_id: string
          sent_at?: string
        }
        Update: {
          chat_id?: number
          market_id?: string
          sent_at?: string
        }
        Relationships: []
      }
      telegram_subscribers: {
        Row: {
          alerts_enabled: boolean
          chat_id: number
          created_at: string
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          alerts_enabled?: boolean
          chat_id: number
          created_at?: string
          updated_at?: string
          username?: string | null
        }
        Update: {
          alerts_enabled?: boolean
          chat_id?: number
          created_at?: string
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      telegram_updates: {
        Row: {
          chat_id: number
          received_at: string
          text: string | null
          update_id: number
        }
        ComputedFields: never
        Insert: {
          chat_id: number
          received_at?: string
          text?: string | null
          update_id: number
        }
        Update: {
          chat_id?: number
          received_at?: string
          text?: string | null
          update_id?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
