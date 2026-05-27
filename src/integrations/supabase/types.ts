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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      carriers: {
        Row: {
          archived_at: string | null
          code: string
          created_at: string
          created_by: string | null
          id: string
          is_default: boolean
          name: string
          supported_modes: Database["public"]["Enums"]["shipment_mode"][]
          tracking_url_template: string | null
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          name: string
          supported_modes?: Database["public"]["Enums"]["shipment_mode"][]
          tracking_url_template?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          name?: string
          supported_modes?: Database["public"]["Enums"]["shipment_mode"][]
          tracking_url_template?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      customs_tariffs: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          description: string
          hs_canada: string | null
          hs_international: string | null
          hs_usa: string | null
          id: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          description: string
          hs_canada?: string | null
          hs_international?: string | null
          hs_usa?: string | null
          id?: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string
          hs_canada?: string | null
          hs_international?: string | null
          hs_usa?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      loads: {
        Row: {
          carrier_code: string
          created_at: string
          created_by: string
          id: string
          notes: string | null
          reference: string
          scheduled_date: string
          shipment_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          carrier_code: string
          created_at?: string
          created_by: string
          id?: string
          notes?: string | null
          reference: string
          scheduled_date: string
          shipment_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          carrier_code?: string
          created_at?: string
          created_by?: string
          id?: string
          notes?: string | null
          reference?: string
          scheduled_date?: string
          shipment_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loads_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
        ]
      }
      news_posts: {
        Row: {
          author_id: string
          content: string
          cover_image_url: string | null
          created_at: string
          excerpt: string | null
          id: string
          published: boolean
          published_at: string | null
          slug: string
          title: string
          updated_at: string
        }
        Insert: {
          author_id: string
          content?: string
          cover_image_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          published?: boolean
          published_at?: string | null
          slug: string
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          content?: string
          cover_image_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          published?: boolean
          published_at?: string | null
          slug?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      permissions: {
        Row: {
          action: string
          code: string
          created_at: string
          description: string | null
          label: string
          module: string
          sort_order: number
        }
        Insert: {
          action: string
          code: string
          created_at?: string
          description?: string | null
          label: string
          module: string
          sort_order?: number
        }
        Update: {
          action?: string
          code?: string
          created_at?: string
          description?: string | null
          label?: string
          module?: string
          sort_order?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          is_active: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      role_permissions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          permission_code: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          permission_code: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          permission_code?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_code_fkey"
            columns: ["permission_code"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["code"]
          },
        ]
      }
      shipment_events: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          external_event_id: string | null
          id: string
          location: string | null
          occurred_at: string
          shipment_id: string
          source: Database["public"]["Enums"]["event_source"]
          status: Database["public"]["Enums"]["shipment_status"]
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          external_event_id?: string | null
          id?: string
          location?: string | null
          occurred_at?: string
          shipment_id: string
          source?: Database["public"]["Enums"]["event_source"]
          status: Database["public"]["Enums"]["shipment_status"]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          external_event_id?: string | null
          id?: string
          location?: string | null
          occurred_at?: string
          shipment_id?: string
          source?: Database["public"]["Enums"]["event_source"]
          status?: Database["public"]["Enums"]["shipment_status"]
        }
        Relationships: [
          {
            foreignKeyName: "shipment_events_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
        ]
      }
      shipments: {
        Row: {
          actual_delivery: string | null
          cargo_description: string | null
          carrier: string
          created_at: string
          created_by: string
          customer_contact: string | null
          customer_name: string | null
          destination_address: string | null
          destination_city: string | null
          destination_company: string | null
          destination_country: string | null
          destination_postal_code: string | null
          direction: Database["public"]["Enums"]["shipment_direction"]
          estimated_delivery: string | null
          height_cm: number | null
          hs_code: string | null
          id: string
          incoterms: string | null
          internal_order_ref: string | null
          last_tracked_at: string | null
          last_tracking_error: string | null
          last_tracking_status: string | null
          length_cm: number | null
          mode: Database["public"]["Enums"]["shipment_mode"]
          notes: string | null
          origin_address: string | null
          origin_city: string | null
          origin_company: string | null
          origin_country: string | null
          origin_postal_code: string | null
          package_count: number | null
          pallet_count: number | null
          po_number: string | null
          reference: string
          service_level: string | null
          ship_date: string | null
          status: Database["public"]["Enums"]["shipment_status"]
          tracking_number: string | null
          updated_at: string
          volume_m3: number | null
          weight_kg: number | null
          width_cm: number | null
        }
        Insert: {
          actual_delivery?: string | null
          cargo_description?: string | null
          carrier: string
          created_at?: string
          created_by: string
          customer_contact?: string | null
          customer_name?: string | null
          destination_address?: string | null
          destination_city?: string | null
          destination_company?: string | null
          destination_country?: string | null
          destination_postal_code?: string | null
          direction?: Database["public"]["Enums"]["shipment_direction"]
          estimated_delivery?: string | null
          height_cm?: number | null
          hs_code?: string | null
          id?: string
          incoterms?: string | null
          internal_order_ref?: string | null
          last_tracked_at?: string | null
          last_tracking_error?: string | null
          last_tracking_status?: string | null
          length_cm?: number | null
          mode: Database["public"]["Enums"]["shipment_mode"]
          notes?: string | null
          origin_address?: string | null
          origin_city?: string | null
          origin_company?: string | null
          origin_country?: string | null
          origin_postal_code?: string | null
          package_count?: number | null
          pallet_count?: number | null
          po_number?: string | null
          reference: string
          service_level?: string | null
          ship_date?: string | null
          status?: Database["public"]["Enums"]["shipment_status"]
          tracking_number?: string | null
          updated_at?: string
          volume_m3?: number | null
          weight_kg?: number | null
          width_cm?: number | null
        }
        Update: {
          actual_delivery?: string | null
          cargo_description?: string | null
          carrier?: string
          created_at?: string
          created_by?: string
          customer_contact?: string | null
          customer_name?: string | null
          destination_address?: string | null
          destination_city?: string | null
          destination_company?: string | null
          destination_country?: string | null
          destination_postal_code?: string | null
          direction?: Database["public"]["Enums"]["shipment_direction"]
          estimated_delivery?: string | null
          height_cm?: number | null
          hs_code?: string | null
          id?: string
          incoterms?: string | null
          internal_order_ref?: string | null
          last_tracked_at?: string | null
          last_tracking_error?: string | null
          last_tracking_status?: string | null
          length_cm?: number | null
          mode?: Database["public"]["Enums"]["shipment_mode"]
          notes?: string | null
          origin_address?: string | null
          origin_city?: string | null
          origin_company?: string | null
          origin_country?: string | null
          origin_postal_code?: string | null
          package_count?: number | null
          pallet_count?: number | null
          po_number?: string | null
          reference?: string
          service_level?: string | null
          ship_date?: string | null
          status?: Database["public"]["Enums"]["shipment_status"]
          tracking_number?: string | null
          updated_at?: string
          volume_m3?: number | null
          weight_kg?: number | null
          width_cm?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "shipments_carrier_fkey"
            columns: ["carrier"]
            isOneToOne: false
            referencedRelation: "carriers"
            referencedColumns: ["code"]
          },
        ]
      }
      shipping_procedure_attachments: {
        Row: {
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          mime_type: string | null
          shipping_procedure_id: string | null
          uploaded_by: string
        }
        Insert: {
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          shipping_procedure_id?: string | null
          uploaded_by: string
        }
        Update: {
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          shipping_procedure_id?: string | null
          uploaded_by?: string
        }
        Relationships: []
      }
      shipping_procedure_documents: {
        Row: {
          author_id: string
          content: string
          created_at: string
          excerpt: string | null
          id: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          author_id: string
          content?: string
          created_at?: string
          excerpt?: string | null
          id?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          content?: string
          created_at?: string
          excerpt?: string | null
          id?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      sop_attachments: {
        Row: {
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          mime_type: string | null
          sop_id: string | null
          uploaded_by: string
        }
        Insert: {
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          sop_id?: string | null
          uploaded_by: string
        }
        Update: {
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          sop_id?: string | null
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "sop_attachments_sop_id_fkey"
            columns: ["sop_id"]
            isOneToOne: false
            referencedRelation: "sop_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      sop_documents: {
        Row: {
          author_id: string
          content: string
          created_at: string
          excerpt: string | null
          id: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          author_id: string
          content?: string
          created_at?: string
          excerpt?: string | null
          id?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          content?: string
          created_at?: string
          excerpt?: string | null
          id?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      super_admin_users: {
        Row: {
          created_at: string
          created_by: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_carrier_access: {
        Row: {
          carrier_code: string
          created_at: string
          created_by: string | null
          id: string
          user_id: string
        }
        Insert: {
          carrier_code: string
          created_at?: string
          created_by?: string | null
          id?: string
          user_id: string
        }
        Update: {
          carrier_code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_carrier_access_carrier_code_fkey"
            columns: ["carrier_code"]
            isOneToOne: false
            referencedRelation: "carriers"
            referencedColumns: ["code"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_latest_news: {
        Args: never
        Returns: {
          cover_image_url: string
          created_at: string
          excerpt: string
          id: string
          published_at: string
          slug: string
          title: string
        }[]
      }
      has_carrier_access: {
        Args: { _carrier_code: string; _user_id: string }
        Returns: boolean
      }
      has_permission: {
        Args: { _code: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_carrier_only_user: { Args: { _user_id: string }; Returns: boolean }
      is_super_admin: { Args: { _user_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "dispatcher" | "viewer" | "bti" | "fives" | "carrier"
      event_source:
        | "manual"
        | "fedex_api"
        | "ups_api"
        | "system"
        | "dhl_api"
        | "purolator_api"
      shipment_direction: "inbound" | "outbound"
      shipment_mode: "courier" | "ltl" | "ftl" | "air" | "sea_fcl" | "sea_lcl"
      shipment_status:
        | "draft"
        | "booked"
        | "picked_up"
        | "in_transit"
        | "customs"
        | "out_for_delivery"
        | "delivered"
        | "exception"
        | "cancelled"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "dispatcher", "viewer", "bti", "fives", "carrier"],
      event_source: [
        "manual",
        "fedex_api",
        "ups_api",
        "system",
        "dhl_api",
        "purolator_api",
      ],
      shipment_direction: ["inbound", "outbound"],
      shipment_mode: ["courier", "ltl", "ftl", "air", "sea_fcl", "sea_lcl"],
      shipment_status: [
        "draft",
        "booked",
        "picked_up",
        "in_transit",
        "customs",
        "out_for_delivery",
        "delivered",
        "exception",
        "cancelled",
      ],
    },
  },
} as const
