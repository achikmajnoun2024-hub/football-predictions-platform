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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      competitions: {
        Row: {
          active: boolean
          country: string | null
          created_at: string
          id: string
          name: string
          tier: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          country?: string | null
          created_at?: string
          id: string
          name: string
          tier?: number
        }
        Update: {
          active?: boolean
          country?: string | null
          created_at?: string
          id?: string
          name?: string
          tier?: number
        }
        Relationships: []
      }
      data_snapshots: {
        Row: {
          captured_at: string
          id: string
          match_id: string
          payload: NonNullable<Json>
          payload_hash: string
          provider: string
        }
        ComputedFields: never
        Insert: {
          captured_at?: string
          id?: string
          match_id: string
          payload: NonNullable<Json>
          payload_hash: string
          provider: string
        }
        Update: {
          captured_at?: string
          id?: string
          match_id?: string
          payload?: NonNullable<Json>
          payload_hash?: string
          provider?: string
        }
        Relationships: [
          {
            foreignKeyName: "data_snapshots_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      experimental_predictions: {
        Row: {
          away_team_matches: number
          confidence: string
          created_at: string
          expected_away_goals: number
          expected_home_goals: number
          experiment_key: string
          explanation: NonNullable<Json>
          home_team_matches: number
          id: string
          issued_at: string
          market: string
          match_id: string
          model_version: string
          outcome: string | null
          probability: number
          selection: string
          settled_at: string | null
          source_snapshot_id: string
          training_matches: number
        }
        ComputedFields: never
        Insert: {
          away_team_matches: number
          confidence: string
          created_at?: string
          expected_away_goals: number
          expected_home_goals: number
          experiment_key: string
          explanation?: NonNullable<Json>
          home_team_matches: number
          id?: string
          issued_at: string
          market: string
          match_id: string
          model_version: string
          outcome?: string | null
          probability: number
          selection: string
          settled_at?: string | null
          source_snapshot_id: string
          training_matches: number
        }
        Update: {
          away_team_matches?: number
          confidence?: string
          created_at?: string
          expected_away_goals?: number
          expected_home_goals?: number
          experiment_key?: string
          explanation?: NonNullable<Json>
          home_team_matches?: number
          id?: string
          issued_at?: string
          market?: string
          match_id?: string
          model_version?: string
          outcome?: string | null
          probability?: number
          selection?: string
          settled_at?: string | null
          source_snapshot_id?: string
          training_matches?: number
        }
        Relationships: [
          {
            foreignKeyName: "experimental_predictions_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "experimental_predictions_source_snapshot_id_fkey"
            columns: ["source_snapshot_id"]
            isOneToOne: false
            referencedRelation: "data_snapshots"
            referencedColumns: ["id"]
          },
        ]
      }
      matches: {
        Row: {
          away_score: number | null
          away_team_id: string
          competition_id: string | null
          created_at: string
          home_score: number | null
          home_team_id: string
          id: string
          kickoff_at: string
          source_updated_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          away_score?: number | null
          away_team_id: string
          competition_id?: string | null
          created_at?: string
          home_score?: number | null
          home_team_id: string
          id: string
          kickoff_at: string
          source_updated_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          away_score?: number | null
          away_team_id?: string
          competition_id?: string | null
          created_at?: string
          home_score?: number | null
          home_team_id?: string
          id?: string
          kickoff_at?: string
          source_updated_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      predictions: {
        Row: {
          confidence: string
          created_at: string
          data_snapshot_id: string
          explanation: NonNullable<Json>
          id: string
          issued_at: string
          market: string
          match_id: string
          model_version: string
          outcome: string | null
          probability: number
          selection: string
          settled_at: string | null
        }
        ComputedFields: never
        Insert: {
          confidence: string
          created_at?: string
          data_snapshot_id: string
          explanation?: NonNullable<Json>
          id?: string
          issued_at: string
          market: string
          match_id: string
          model_version: string
          outcome?: string | null
          probability: number
          selection: string
          settled_at?: string | null
        }
        Update: {
          confidence?: string
          created_at?: string
          data_snapshot_id?: string
          explanation?: NonNullable<Json>
          id?: string
          issued_at?: string
          market?: string
          match_id?: string
          model_version?: string
          outcome?: string | null
          probability?: number
          selection?: string
          settled_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "predictions_data_snapshot_id_fkey"
            columns: ["data_snapshot_id"]
            isOneToOne: false
            referencedRelation: "data_snapshots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "predictions_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: true
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_sync_state: {
        Row: {
          details: NonNullable<Json>
          id: string
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          details?: NonNullable<Json>
          id: string
          synced_at: string
        }
        Update: {
          details?: NonNullable<Json>
          id?: string
          synced_at?: string
        }
        Relationships: []
      }
      teams: {
        Row: {
          country: string | null
          created_at: string
          crest_url: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          country?: string | null
          created_at?: string
          crest_url?: string | null
          id: string
          name: string
        }
        Update: {
          country?: string | null
          created_at?: string
          crest_url?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      settle_experimental_predictions: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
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
