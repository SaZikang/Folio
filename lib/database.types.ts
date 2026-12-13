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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      api_keys: {
        Row: {
          encrypted_key: string
          provider: string
          updated_at: string
          user_id: string
        }
        Insert: {
          encrypted_key: string
          provider: string
          updated_at?: string
          user_id: string
        }
        Update: {
          encrypted_key?: string
          provider?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      api_limits: {
        Row: {
          count: number
          user_id: string
          window_start: string
        }
        Insert: {
          count?: number
          user_id: string
          window_start?: string
        }
        Update: {
          count?: number
          user_id?: string
          window_start?: string
        }
        Relationships: []
      }
      app_secrets: {
        Row: {
          name: string
          value: string
        }
        Insert: {
          name: string
          value: string
        }
        Update: {
          name?: string
          value?: string
        }
        Relationships: []
      }
      budgets: {
        Row: {
          amount: number
          category: string
          currency: string
          id: string
          user_id: string
        }
        Insert: {
          amount: number
          category: string
          currency?: string
          id?: string
          user_id: string
        }
        Update: {
          amount?: number
          category?: string
          currency?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          id: string
          name: string
          user_id: string
        }
        Insert: {
          id?: string
          name: string
          user_id: string
        }
        Update: {
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      entries: {
        Row: {
          asset: string
          category: string
          created_at: string
          currency: string
          date: string
          description: string
          id: string
          image: string | null
          import_id: string | null
          kind: string
          name: string
          normalized_price: number | null
          price: number
          quantity: number
          sequence: number
          symbol: string
          user_id: string
          valuation_currency: string | null
        }
        Insert: {
          asset: string
          category?: string
          created_at?: string
          currency: string
          date: string
          description?: string
          id?: string
          image?: string | null
          import_id?: string | null
          kind: string
          name?: string
          normalized_price?: number | null
          price: number
          quantity?: number
          sequence?: never
          symbol?: string
          user_id: string
          valuation_currency?: string | null
        }
        Update: {
          asset?: string
          category?: string
          created_at?: string
          currency?: string
          date?: string
          description?: string
          id?: string
          image?: string | null
          import_id?: string | null
          kind?: string
          name?: string
          normalized_price?: number | null
          price?: number
          quantity?: number
          sequence?: never
          symbol?: string
          user_id?: string
          valuation_currency?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "entries_import_id_user_id_fkey"
            columns: ["import_id", "user_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      fx: {
        Row: {
          rates: Json
          updated_at: string
          user_id: string
        }
        Insert: {
          rates: Json
          updated_at?: string
          user_id: string
        }
        Update: {
          rates?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      imports: {
        Row: {
          created_at: string
          id: string
          name: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      instruments: {
        Row: {
          asset: string
          currency: string
          name: string
          price_scale: number
          symbol: string
          user_id: string
        }
        Insert: {
          asset: string
          currency: string
          name: string
          price_scale?: number
          symbol: string
          user_id: string
        }
        Update: {
          asset?: string
          currency?: string
          name?: string
          price_scale?: number
          symbol?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          dedupe: string | null
          id: string
          read_at: string | null
          title: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          dedupe?: string | null
          id?: string
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          dedupe?: string | null
          id?: string
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      preferences: {
        Row: {
          auto_import_confirm_each: boolean
          auto_import_own_name: string
          avatar: string
          base_currency: string
          graph_range: string
          graph_ranges: Json
          hidden: Json
          layout: Json
          onboarded: boolean
          theme: string
          timezone: string
          user_id: string
        }
        Insert: {
          auto_import_confirm_each?: boolean
          auto_import_own_name?: string
          avatar?: string
          base_currency?: string
          graph_range?: string
          graph_ranges?: Json
          hidden?: Json
          layout?: Json
          onboarded?: boolean
          theme?: string
          timezone?: string
          user_id: string
        }
        Update: {
          auto_import_confirm_each?: boolean
          auto_import_own_name?: string
          avatar?: string
          base_currency?: string
          graph_range?: string
          graph_ranges?: Json
          hidden?: Json
          layout?: Json
          onboarded?: boolean
          theme?: string
          timezone?: string
          user_id?: string
        }
        Relationships: []
      }
      quote_history: {
        Row: {
          asset: string
          currency: string
          price: number
          recorded_at: string
          symbol: string
          user_id: string
        }
        Insert: {
          asset: string
          currency: string
          price: number
          recorded_at?: string
          symbol: string
          user_id: string
        }
        Update: {
          asset?: string
          currency?: string
          price?: number
          recorded_at?: string
          symbol?: string
          user_id?: string
        }
        Relationships: []
      }
      quotes: {
        Row: {
          asset: string
          change: number | null
          currency: string
          fetched_at: string
          image: string | null
          name: string | null
          price: number
          symbol: string
          updated_at: string
          user_id: string
        }
        Insert: {
          asset: string
          change?: number | null
          currency: string
          fetched_at?: string
          image?: string | null
          name?: string | null
          price: number
          symbol: string
          updated_at?: string
          user_id: string
        }
        Update: {
          asset?: string
          change?: number | null
          currency?: string
          fetched_at?: string
          image?: string | null
          name?: string | null
          price?: number
          symbol?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      recurring: {
        Row: {
          amount: number
          category: string
          currency: string
          day: number
          description: string
          id: string
          kind: string
          next_date: string
          user_id: string
        }
        Insert: {
          amount: number
          category: string
          currency: string
          day: number
          description?: string
          id?: string
          kind: string
          next_date: string
          user_id: string
        }
        Update: {
          amount?: number
          category?: string
          currency?: string
          day?: number
          description?: string
          id?: string
          kind?: string
          next_date?: string
          user_id?: string
        }
        Relationships: []
      }
      snapshots: {
        Row: {
          currency: string
          id: string
          recorded_at: string
          user_id: string
          values: Json
        }
        Insert: {
          currency: string
          id?: string
          recorded_at?: string
          user_id: string
          values: Json
        }
        Update: {
          currency?: string
          id?: string
          recorded_at?: string
          user_id?: string
          values?: Json
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      consume_api_limit: { Args: { target: string }; Returns: boolean }
      import_entries:
        | { Args: { batch_name: string; rows: Json }; Returns: string }
        | {
            Args: { batch_name: string; request_id: string; rows: Json }
            Returns: string
          }
      maintain_account: { Args: { target?: string }; Returns: undefined }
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
