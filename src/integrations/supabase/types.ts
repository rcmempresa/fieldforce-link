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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      attachments: {
        Row: {
          filename: string
          id: string
          uploaded_at: string
          uploaded_by: string | null
          url: string
          work_order_id: string
        }
        ComputedFields: never
        Insert: {
          filename: string
          id?: string
          uploaded_at?: string
          uploaded_by?: string | null
          url: string
          work_order_id: string
        }
        Update: {
          filename?: string
          id?: string
          uploaded_at?: string
          uploaded_by?: string | null
          url?: string
          work_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attachments_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attachments_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      client_locations: {
        Row: {
          id: string
          client_id: string
          name: string
          address: string | null
          notes: string | null
          active: boolean
          created_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          client_id: string
          name: string
          address?: string | null
          notes?: string | null
          active?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          client_id?: string
          name?: string
          address?: string | null
          notes?: string | null
          active?: boolean
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_locations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          label: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          label?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          label?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      client_hour_quotas: {
        Row: {
          client_id: string
          contracted_hours: number
          created_at: string
          id: string
          lock_when_exhausted: boolean
          manually_unlocked: boolean
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          contracted_hours?: number
          created_at?: string
          id?: string
          lock_when_exhausted?: boolean
          manually_unlocked?: boolean
          updated_at?: string
          year: number
        }
        Update: {
          client_id?: string
          contracted_hours?: number
          created_at?: string
          id?: string
          lock_when_exhausted?: boolean
          manually_unlocked?: boolean
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_hour_quotas_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_locations: {
        Row: {
          active: boolean
          address: string | null
          client_id: string
          created_at: string
          id: string
          name: string
          notes: string | null
          source_client_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          address?: string | null
          client_id: string
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          source_client_id?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          address?: string | null
          client_id?: string
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          source_client_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_locations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_locations_source_client_id_fkey"
            columns: ["source_client_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      email_logs: {
        Row: {
          created_at: string
          email: string
          error_message: string | null
          id: string
          notification_type: string
          sent_at: string
          status: string
          subject: string
          user_id: string
          work_order_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          error_message?: string | null
          id?: string
          notification_type: string
          sent_at?: string
          status?: string
          subject: string
          user_id: string
          work_order_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          error_message?: string | null
          id?: string
          notification_type?: string
          sent_at?: string
          status?: string
          subject?: string
          user_id?: string
          work_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_logs_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_categories: {
        Row: {
          active: boolean
          created_at: string
          hourly_rate: number | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          hourly_rate?: number | null
          id?: string
          name: string
        }
        Update: {
          active?: boolean
          created_at?: string
          hourly_rate?: number | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      employee_category_assignments: {
        Row: {
          category_id: string
          created_at: string
          id: string
          service_type: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          id?: string
          service_type?: string | null
          user_id: string
        }
        Update: {
          category_id?: string
          created_at?: string
          id?: string
          service_type?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_category_assignments_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "employee_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_category_assignments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_attachments: {
        Row: {
          equipment_id: string
          filename: string
          id: string
          uploaded_at: string
          uploaded_by: string | null
          url: string
        }
        ComputedFields: never
        Insert: {
          equipment_id: string
          filename: string
          id?: string
          uploaded_at?: string
          uploaded_by?: string | null
          url: string
        }
        Update: {
          equipment_id?: string
          filename?: string
          id?: string
          uploaded_at?: string
          uploaded_by?: string | null
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_attachments_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipments"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_model_faults: {
        Row: {
          brand_key: string
          causes: string[]
          created_at: string
          created_by: string | null
          id: string
          model_key: string
          symptom: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand_key?: string
          causes?: string[]
          created_at?: string
          created_by?: string | null
          id?: string
          model_key: string
          symptom: string
          updated_at?: string
        }
        Update: {
          brand_key?: string
          causes?: string[]
          created_at?: string
          created_by?: string | null
          id?: string
          model_key?: string
          symptom?: string
          updated_at?: string
        }
        Relationships: []
      }
      equipment_model_manuals: {
        Row: {
          brand_key: string
          created_at: string
          filename: string
          id: string
          kind: string
          model_key: string
          uploaded_by: string | null
          url: string
        }
        ComputedFields: never
        Insert: {
          brand_key?: string
          created_at?: string
          filename: string
          id?: string
          kind: string
          model_key: string
          uploaded_by?: string | null
          url: string
        }
        Update: {
          brand_key?: string
          created_at?: string
          filename?: string
          id?: string
          kind?: string
          model_key?: string
          uploaded_by?: string | null
          url?: string
        }
        Relationships: []
      }
      equipments: {
        Row: {
          brand: string | null
          category: string
          client_id: string
          created_at: string
          equipment_type: string
          id: string
          location: string | null
          location_id: string | null
          manufacture_year: number | null
          model: string | null
          name: string
          notes: string | null
          outdoor_model: string | null
          outdoor_serial_number: string | null
          power: string | null
          refrigerant: string | null
          refrigerant_charge_kg: number | null
          serial_number: string | null
          updated_at: string
          voltage: string | null
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          category?: string
          client_id: string
          created_at?: string
          equipment_type?: string
          id?: string
          location?: string | null
          location_id?: string | null
          manufacture_year?: number | null
          model?: string | null
          name: string
          notes?: string | null
          outdoor_model?: string | null
          outdoor_serial_number?: string | null
          power?: string | null
          refrigerant?: string | null
          refrigerant_charge_kg?: number | null
          serial_number?: string | null
          updated_at?: string
          voltage?: string | null
        }
        Update: {
          brand?: string | null
          category?: string
          client_id?: string
          created_at?: string
          equipment_type?: string
          id?: string
          location?: string | null
          location_id?: string | null
          manufacture_year?: number | null
          model?: string | null
          name?: string
          notes?: string | null
          outdoor_model?: string | null
          outdoor_serial_number?: string | null
          power?: string | null
          refrigerant?: string | null
          refrigerant_charge_kg?: number | null
          serial_number?: string | null
          updated_at?: string
          voltage?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "equipments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipments_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "client_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount: number | null
          created_at: string
          id: string
          invoice_number: string
          pdf_url: string | null
          work_order_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string
          id?: string
          invoice_number: string
          pdf_url?: string | null
          work_order_id: string
        }
        Update: {
          amount?: number | null
          created_at?: string
          id?: string
          invoice_number?: string
          pdf_url?: string | null
          work_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_contract_equipments: {
        Row: {
          contract_id: string
          equipment_id: string
          id: string
          unit_part: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          equipment_id: string
          id?: string
          unit_part?: string
        }
        Update: {
          contract_id?: string
          equipment_id?: string
          id?: string
          unit_part?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_contract_equipments_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "maintenance_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_contract_equipments_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipments"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_contracts: {
        Row: {
          client_id: string
          contract_type: string
          created_at: string
          created_by: string | null
          frequency: string
          id: string
          location_id: string | null
          next_date: string
          notes: string | null
          start_date: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          contract_type: string
          created_at?: string
          created_by?: string | null
          frequency: string
          id?: string
          location_id?: string | null
          next_date?: string
          notes?: string | null
          start_date?: string
          status?: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          contract_type?: string
          created_at?: string
          created_by?: string | null
          frequency?: string
          id?: string
          location_id?: string | null
          next_date?: string
          notes?: string | null
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_contracts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_contracts_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "client_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_reports: {
        Row: {
          approval_date: string | null
          approved_by_name: string | null
          building: string | null
          checklist_items: Json | null
          created_at: string | null
          created_by: string | null
          designation: string | null
          designation_serial: string | null
          end_time: string | null
          equipment_name: string | null
          equipment_serial: string | null
          floor_number: string | null
          general_observations: string | null
          id: string
          materials: Json | null
          measurements: Json | null
          next_maintenance: string | null
          pdf_url: string | null
          recommendations: string | null
          report_date: string | null
          report_type: string
          specific_location: string | null
          start_time: string | null
          status: string | null
          supervisor_name: string | null
          supervisor_signature: string | null
          technician_id: string | null
          technician_name: string | null
          technician_signature: string | null
          updated_at: string | null
          work_order_id: string
        }
        ComputedFields: never
        Insert: {
          approval_date?: string | null
          approved_by_name?: string | null
          building?: string | null
          checklist_items?: Json | null
          created_at?: string | null
          created_by?: string | null
          designation?: string | null
          designation_serial?: string | null
          end_time?: string | null
          equipment_name?: string | null
          equipment_serial?: string | null
          floor_number?: string | null
          general_observations?: string | null
          id?: string
          materials?: Json | null
          measurements?: Json | null
          next_maintenance?: string | null
          pdf_url?: string | null
          recommendations?: string | null
          report_date?: string | null
          report_type: string
          specific_location?: string | null
          start_time?: string | null
          status?: string | null
          supervisor_name?: string | null
          supervisor_signature?: string | null
          technician_id?: string | null
          technician_name?: string | null
          technician_signature?: string | null
          updated_at?: string | null
          work_order_id: string
        }
        Update: {
          approval_date?: string | null
          approved_by_name?: string | null
          building?: string | null
          checklist_items?: Json | null
          created_at?: string | null
          created_by?: string | null
          designation?: string | null
          designation_serial?: string | null
          end_time?: string | null
          equipment_name?: string | null
          equipment_serial?: string | null
          floor_number?: string | null
          general_observations?: string | null
          id?: string
          materials?: Json | null
          measurements?: Json | null
          next_maintenance?: string | null
          pdf_url?: string | null
          recommendations?: string | null
          report_date?: string | null
          report_type?: string
          specific_location?: string | null
          start_time?: string | null
          status?: string | null
          supervisor_name?: string | null
          supervisor_signature?: string | null
          technician_id?: string | null
          technician_name?: string | null
          technician_signature?: string | null
          updated_at?: string | null
          work_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_reports_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_reports_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      material_catalog: {
        Row: {
          active: boolean
          created_at: string
          created_by: string
          default_unit: string
          id: string
          name: string
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          created_by: string
          default_unit?: string
          id?: string
          name: string
          reference?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string
          default_unit?: string
          id?: string
          name?: string
          reference?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          channel: Database["public"]["Enums"]["notification_channel"]
          created_at: string
          id: string
          payload: Json | null
          status: string
          type: string
          user_id: string
          work_order_id: string | null
        }
        ComputedFields: never
        Insert: {
          channel: Database["public"]["Enums"]["notification_channel"]
          created_at?: string
          id?: string
          payload?: Json | null
          status?: string
          type: string
          user_id: string
          work_order_id?: string | null
        }
        Update: {
          channel?: Database["public"]["Enums"]["notification_channel"]
          created_at?: string
          id?: string
          payload?: Json | null
          status?: string
          type?: string
          user_id?: string
          work_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_unavailabilities: {
        Row: {
          created_at: string
          created_by: string | null
          end_date: string
          id: string
          notes: string | null
          reason: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          start_date: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          end_date: string
          id?: string
          notes?: string | null
          reason?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          end_date?: string
          id?: string
          notes?: string | null
          reason?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_unavailabilities_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_unavailabilities_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          address: string | null
          company_name: string | null
          created_at: string
          id: string
          name: string
          nif: string | null
          notification_email: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          company_name?: string | null
          created_at?: string
          id: string
          name: string
          nif?: string | null
          notification_email?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          company_name?: string | null
          created_at?: string
          id?: string
          name?: string
          nif?: string | null
          notification_email?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      quotes: {
        Row: {
          accepted_at: string | null
          client_address: string | null
          client_email: string | null
          client_id: string | null
          client_name: string
          client_nif: string | null
          client_phone: string | null
          created_at: string
          created_by: string | null
          id: string
          internal_notes: string | null
          items: NonNullable<Json>
          location_id: string | null
          notes: string | null
          reference: string | null
          requires_visit: boolean
          sent_at: string | null
          status: string
          subtotal: number
          total: number
          updated_at: string
          valid_days: number
          valid_until: string | null
          vat_amount: number
          vat_rate: number
          work_order_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          client_address?: string | null
          client_email?: string | null
          client_id?: string | null
          client_name: string
          client_nif?: string | null
          client_phone?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          internal_notes?: string | null
          items?: NonNullable<Json>
          location_id?: string | null
          notes?: string | null
          reference?: string | null
          requires_visit?: boolean
          sent_at?: string | null
          status?: string
          subtotal?: number
          total?: number
          updated_at?: string
          valid_days?: number
          valid_until?: string | null
          vat_amount?: number
          vat_rate?: number
          work_order_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          client_address?: string | null
          client_email?: string | null
          client_id?: string | null
          client_name?: string
          client_nif?: string | null
          client_phone?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          internal_notes?: string | null
          items?: NonNullable<Json>
          location_id?: string | null
          notes?: string | null
          reference?: string | null
          requires_visit?: boolean
          sent_at?: string | null
          status?: string
          subtotal?: number
          total?: number
          updated_at?: string
          valid_days?: number
          valid_until?: string | null
          vat_amount?: number
          vat_rate?: number
          work_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quotes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "client_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      service_rates: {
        Row: {
          category_id: string
          created_at: string
          id: string
          price_excl_vat: number
          reference: string | null
          regime: string
          service_type: string
          updated_at: string
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          id?: string
          price_excl_vat?: number
          reference?: string | null
          regime: string
          service_type: string
          updated_at?: string
          vat_rate?: number
        }
        Update: {
          category_id?: string
          created_at?: string
          id?: string
          price_excl_vat?: number
          reference?: string | null
          regime?: string
          service_type?: string
          updated_at?: string
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "service_rates_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "employee_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      time_entries: {
        Row: {
          created_at: string
          duration_hours: number | null
          end_time: string | null
          id: string
          note: string | null
          pause_reason: Database["public"]["Enums"]["pause_reason"] | null
          service_type: string | null
          start_time: string
          updated_at: string
          user_id: string
          work_order_id: string
          work_regime: Database["public"]["Enums"]["work_regime"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_hours?: number | null
          end_time?: string | null
          id?: string
          note?: string | null
          pause_reason?: Database["public"]["Enums"]["pause_reason"] | null
          service_type?: string | null
          start_time: string
          updated_at?: string
          user_id: string
          work_order_id: string
          work_regime?: Database["public"]["Enums"]["work_regime"]
        }
        Update: {
          created_at?: string
          duration_hours?: number | null
          end_time?: string | null
          id?: string
          note?: string | null
          pause_reason?: Database["public"]["Enums"]["pause_reason"] | null
          service_type?: string | null
          start_time?: string
          updated_at?: string
          user_id?: string
          work_order_id?: string
          work_regime?: Database["public"]["Enums"]["work_regime"]
        }
        Relationships: [
          {
            foreignKeyName: "time_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          approved: boolean
          approved_at: string | null
          approved_by: string | null
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          approved?: boolean
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      work_order_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          category_id: string | null
          id: string
          service_type: string | null
          tecnico_status: string
          user_id: string
          work_order_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          category_id?: string | null
          id?: string
          service_type?: string | null
          tecnico_status?: string
          user_id: string
          work_order_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          category_id?: string | null
          id?: string
          service_type?: string | null
          tecnico_status?: string
          user_id?: string
          work_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_order_assignments_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_order_assignments_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "employee_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_order_assignments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_order_assignments_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      work_order_equipments: {
        Row: {
          created_at: string
          equipment_id: string
          id: string
          unit_part: string
          work_order_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          equipment_id: string
          id?: string
          unit_part?: string
          work_order_id: string
        }
        Update: {
          created_at?: string
          equipment_id?: string
          id?: string
          unit_part?: string
          work_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_order_equipments_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_order_equipments_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      work_order_materials: {
        Row: {
          created_at: string
          created_by: string | null
          description: string
          id: string
          quantity: number
          unit: string | null
          work_order_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          quantity?: number
          unit?: string | null
          work_order_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          quantity?: number
          unit?: string | null
          work_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_order_materials_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_order_materials_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      work_order_previous_assignments: {
        Row: {
          id: string
          reason: string
          removed_at: string
          user_id: string
          work_order_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          reason?: string
          removed_at?: string
          user_id: string
          work_order_id: string
        }
        Update: {
          id?: string
          reason?: string
          removed_at?: string
          user_id?: string
          work_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_order_previous_assignments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_order_previous_assignments_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      work_order_travel: {
        Row: {
          id: string
          quantity: number
          regime: string
          updated_at: string | null
          work_order_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          quantity?: number
          regime: string
          updated_at?: string | null
          work_order_id: string
        }
        Update: {
          id?: string
          quantity?: number
          regime?: string
          updated_at?: string | null
          work_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_order_travel_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      work_orders: {
        Row: {
          address: string | null
          client_id: string
          contract_decision_pending: boolean
          contract_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_after_hours: boolean
          is_labor_hours: boolean
          location_id: string | null
          missing_material_note: string | null
          missing_material_since: string | null
          needs_scheduling: boolean
          notes: string | null
          priority: Database["public"]["Enums"]["work_order_priority"]
          reference: string | null
          scheduled_date: string | null
          service_type: Database["public"]["Enums"]["work_order_service_type"]
          service_types: string[]
          status: Database["public"]["Enums"]["work_order_status"]
          title: string
          total_hours: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          client_id: string
          contract_decision_pending?: boolean
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_after_hours?: boolean
          is_labor_hours?: boolean
          location_id?: string | null
          missing_material_note?: string | null
          missing_material_since?: string | null
          needs_scheduling?: boolean
          notes?: string | null
          priority?: Database["public"]["Enums"]["work_order_priority"]
          reference?: string | null
          scheduled_date?: string | null
          service_type?: Database["public"]["Enums"]["work_order_service_type"]
          service_types?: string[]
          status?: Database["public"]["Enums"]["work_order_status"]
          title: string
          total_hours?: number | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          client_id?: string
          contract_decision_pending?: boolean
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_after_hours?: boolean
          is_labor_hours?: boolean
          location_id?: string | null
          missing_material_note?: string | null
          missing_material_since?: string | null
          needs_scheduling?: boolean
          notes?: string | null
          priority?: Database["public"]["Enums"]["work_order_priority"]
          reference?: string | null
          scheduled_date?: string | null
          service_type?: Database["public"]["Enums"]["work_order_service_type"]
          service_types?: string[]
          status?: Database["public"]["Enums"]["work_order_status"]
          title?: string
          total_hours?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_orders_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "maintenance_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "client_locations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_access_equipment: {
        Args: { _eq: string; _user: string }
        Returns: boolean
      }
      can_access_work_order: {
        Args: { _user: string; _wo: string }
        Returns: boolean
      }
      complete_work_order: { Args: { _wo: string }; Returns: undefined }
      convert_client_to_location: {
        Args: { _source: string; _target: string }
        Returns: string
      }
      create_contract_work_order: {
        Args: { _contract: string; _scheduled?: string; _technician?: string }
        Returns: string
      }
      decide_contract: {
        Args: {
          _continue: boolean
          _scheduled?: string
          _technician?: string
          _wo: string
        }
        Returns: string
      }
      employee_visible_profile_ids: {
        Args: { _viewer: string }
        Returns: string[]
      }
      get_client_hours_used: {
        Args: { _client_id: string; _year: number }
        Returns: number
      }
      get_equipment_history: { Args: { _equipment: string }; Returns: Json }
      get_user_roles: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"][]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_approved: { Args: { _user_id: string }; Returns: boolean }
      is_client_hours_locked: { Args: { _client_id: string }; Returns: boolean }
      is_first_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_previous_assignee: {
        Args: { _user: string; _wo: string }
        Returns: boolean
      }
      my_closed_work_orders_hours: {
        Args: Record<PropertyKey, never>
        Returns: {
          client_name: string
          created_at: string
          hours: number
          id: string
          reference: string
          scheduled_date: string
          status: string
          title: string
        }[]
      }
      my_completed_count: { Args: Record<PropertyKey, never>; Returns: number }
      my_hours_since: { Args: { _from: string }; Returns: number }
      my_time_entries_since: {
        Args: { _from: string }
        Returns: {
          duration_hours: number
          start_time: string
          work_regime: string
        }[]
      }
      my_work_orders_team: {
        Args: { _wo_ids: string[] }
        Returns: {
          assigned: boolean
          hours: number
          name: string
          user_id: string
          work_order_id: string
        }[]
      }
      pause_work_order: {
        Args: {
          _entry: string
          _note?: string
          _reason: Database["public"]["Enums"]["pause_reason"]
        }
        Returns: string
      }
      reassign_previous_technicians: {
        Args: { _wo: string }
        Returns: undefined
      }
      release_assignments_for_missing_material: {
        Args: { _wo: string }
        Returns: undefined
      }
      review_unavailability: {
        Args: { _approve: boolean; _id: string; _note?: string }
        Returns: undefined
      }
      set_missing_material: {
        Args: { _note: string; _wo: string }
        Returns: undefined
      }
      wo_is_open: { Args: { _wo: string }; Returns: boolean }
      work_order_people_names: {
        Args: { _wo_ids: string[] }
        Returns: {
          assigned: boolean
          name: string
          user_id: string
          work_order_id: string
        }[]
      }
    }
    Enums: {
      app_role: "manager" | "employee" | "client"
      notification_channel: "email" | "sms" | "both"
      pause_reason:
        | "falta_material"
        | "enviado_oficina"
        | "enviado_orcamento"
        | "assinatura_gerente"
        | "saida_temporaria"
      user_role: "manager" | "employee" | "client"
      work_order_priority: "low" | "medium" | "high" | "urgent"
      work_order_service_type:
        | "repair"
        | "maintenance"
        | "installation"
        | "warranty"
      work_order_status:
        | "pending"
        | "approved"
        | "in_progress"
        | "completed"
        | "cancelled"
        | "awaiting_approval"
        | "invoiced"
        | "awaiting_purchase_order"
        | "paused"
      work_regime: "labor" | "after"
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
    Enums: {
      app_role: ["manager", "employee", "client"],
      notification_channel: ["email", "sms", "both"],
      pause_reason: [
        "falta_material",
        "enviado_oficina",
        "enviado_orcamento",
        "assinatura_gerente",
        "saida_temporaria",
      ],
      user_role: ["manager", "employee", "client"],
      work_order_priority: ["low", "medium", "high", "urgent"],
      work_order_service_type: [
        "repair",
        "maintenance",
        "installation",
        "warranty",
      ],
      work_order_status: [
        "pending",
        "approved",
        "in_progress",
        "completed",
        "cancelled",
        "awaiting_approval",
        "invoiced",
        "awaiting_purchase_order",
        "paused",
      ],
      work_regime: ["labor", "after"],
    },
  },
} as const
