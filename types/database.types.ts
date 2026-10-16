export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type GuaranteeEntryRow = { id:string;reservation_id:string;request_key:string;request:Json;kind:'collection'|'return'|'deduction';status:'pending'|'completed'|'failed';amount:number;method:string;reference:string|null;reason:string;recorded_by:string;created_at:string;verified_at:string|null;receipt_snapshot:Json|null }
export type GuaranteeDeductionRow = {id:string;reservation_id:string;request_key:string;request:Json;amount:number;reason:string;evidence:string;status:'pending'|'approved'|'rejected';requested_by:string;created_at:string;decided_by:string|null;decided_at:string|null;decision_reason:string|null}
export type PaymentAdjustmentRow = {id:string;request_key:string;request:Json;reservation_id:string;payment_id:string;kind:'refund'|'correction';amount:number;reason:string;evidence:string;refund_method:string|null;external_reference:string|null;status:'pending'|'authorized'|'approved'|'rejected';workflow_version:number;executed_by:string|null;executed_at:string|null;execution_reason:string|null;requested_by:string;created_at:string;decided_by:string|null;decided_at:string|null;decision_reason:string|null;resulting_payment_id:string|null}
export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      guarantee_entries: {
        Row: GuaranteeEntryRow
        Insert: Partial<GuaranteeEntryRow> & Pick<GuaranteeEntryRow,'reservation_id'|'request_key'|'request'|'kind'|'status'|'amount'|'method'|'reason'|'recorded_by'>
        Update: Partial<GuaranteeEntryRow>
        Relationships: []
      }
      guarantee_deductions: {
        Row: GuaranteeDeductionRow
        Insert: Partial<GuaranteeDeductionRow> & Pick<GuaranteeDeductionRow,'reservation_id'|'request_key'|'request'|'amount'|'reason'|'evidence'|'requested_by'>
        Update: Partial<GuaranteeDeductionRow>
        Relationships: []
      }
      payment_adjustments: {
        Row: PaymentAdjustmentRow
        Insert: Partial<PaymentAdjustmentRow> & Pick<PaymentAdjustmentRow,'request_key'|'request'|'reservation_id'|'payment_id'|'kind'|'amount'|'reason'|'evidence'|'requested_by'>
        Update: Partial<PaymentAdjustmentRow>
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          changed_at: string
          changed_by: string | null
          id: number
          new_data: Json | null
          old_data: Json | null
          record_id: string
          table_name: string
        }
        Insert: {
          action: string
          changed_at?: string
          changed_by?: string | null
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id: string
          table_name: string
        }
        Update: {
          action?: string
          changed_at?: string
          changed_by?: string | null
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string
          table_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_notes: {
        Row: {
          created_at: string
          created_by: string
          customer_id: string
          id: string
          note: string
          reservation_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          customer_id: string
          id?: string
          note: string
          reservation_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          customer_id?: string
          id?: string
          note?: string
          reservation_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_notes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_notes_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_notes_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservation_financials"
            referencedColumns: ["reservation_id"]
          },
          {
            foreignKeyName: "customer_notes_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          created_at: string
          created_by: string | null
          driving_license_number: string | null
          email: string | null
          full_name: string
          id: string
          national_id_number: string | null
          phone: string
          status: Database["public"]["Enums"]["customer_status"]
          updated_at: string
          updated_by: string | null
          whatsapp_phone: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          driving_license_number?: string | null
          email?: string | null
          full_name: string
          id?: string
          national_id_number?: string | null
          phone: string
          status?: Database["public"]["Enums"]["customer_status"]
          updated_at?: string
          updated_by?: string | null
          whatsapp_phone?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          driving_license_number?: string | null
          email?: string | null
          full_name?: string
          id?: string
          national_id_number?: string | null
          phone?: string
          status?: Database["public"]["Enums"]["customer_status"]
          updated_at?: string
          updated_by?: string | null
          whatsapp_phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          staff_request_key: string | null
          receipt_snapshot: Json | null
          amount: number
          checkout_expires_at: string | null
          completed_at: string | null
          created_at: string
          direction: Database["public"]["Enums"]["payment_direction"]
          external_reference: string | null
          id: string
          idempotency_key: string | null
          method: Database["public"]["Enums"]["payment_method"]
          metadata: Json
          notes: string | null
          provider: string | null
          provider_status: string | null
          received_at: string
          recorded_by: string | null
          reservation_id: string
          status: Database["public"]["Enums"]["payment_status"]
          updated_at: string
        }
        Insert: {
          amount: number
          staff_request_key?: string | null
          receipt_snapshot?: Json | null
          checkout_expires_at?: string | null
          completed_at?: string | null
          created_at?: string
          direction?: Database["public"]["Enums"]["payment_direction"]
          external_reference?: string | null
          id?: string
          idempotency_key?: string | null
          method: Database["public"]["Enums"]["payment_method"]
          metadata?: Json
          notes?: string | null
          provider?: string | null
          provider_status?: string | null
          received_at?: string
          recorded_by?: string | null
          reservation_id: string
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
        }
        Update: {
          amount?: number
          staff_request_key?: string | null
          receipt_snapshot?: Json | null
          checkout_expires_at?: string | null
          completed_at?: string | null
          created_at?: string
          direction?: Database["public"]["Enums"]["payment_direction"]
          external_reference?: string | null
          id?: string
          idempotency_key?: string | null
          method?: Database["public"]["Enums"]["payment_method"]
          metadata?: Json
          notes?: string | null
          provider?: string | null
          provider_status?: string | null
          received_at?: string
          recorded_by?: string | null
          reservation_id?: string
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservation_financials"
            referencedColumns: ["reservation_id"]
          },
          {
            foreignKeyName: "payments_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          is_active: boolean
          role: Database["public"]["Enums"]["staff_role"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          full_name: string
          id: string
          is_active?: boolean
          role: Database["public"]["Enums"]["staff_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          is_active?: boolean
          role?: Database["public"]["Enums"]["staff_role"]
          updated_at?: string
        }
        Relationships: []
      }
      staff_invitations: {
        Row: {
          accepted_at: string | null
          auth_user_id: string
          created_at: string
          created_by: string
          email: string
          expires_at: string
          id: string
          revoked_at: string | null
          updated_at: string
        }
        Insert: {
          accepted_at?: string | null
          auth_user_id: string
          created_at?: string
          created_by: string
          email: string
          expires_at: string
          id?: string
          revoked_at?: string | null
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          auth_user_id?: string
          created_at?: string
          created_by?: string
          email?: string
          expires_at?: string
          id?: string
          revoked_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_invitations_auth_user_id_fkey"
            columns: ["auth_user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_invitations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reservation_holds: {
        Row: {
          created_at: string
          ends_at: string
          expires_at: string
          id: string
          release_reason: string | null
          released_at: string | null
          reservation_id: string
          starts_at: string
          vehicle_id: string
        }
        Insert: {
          created_at?: string
          ends_at: string
          expires_at: string
          id?: string
          release_reason?: string | null
          released_at?: string | null
          reservation_id: string
          starts_at: string
          vehicle_id: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          expires_at?: string
          id?: string
          release_reason?: string | null
          released_at?: string | null
          reservation_id?: string
          starts_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservation_holds_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: true
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservation_holds_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      reservation_amendments: {
        Row: { request_key:string; reservation_id:string; actor_id:string; reason:string; request:Json; before_data:Json; after_data:Json; created_at:string }
        Insert: { request_key:string; reservation_id:string; actor_id:string; reason:string; request:Json; before_data:Json; after_data:Json; created_at?:string }
        Update: { reason?:string }
        Relationships: []
      }
      signed_rental_extensions: {
        Row:{id:string;reservation_id:string;token:string;status:string;approved_by:string;request:Json;baseline:Json;document:Json;hold_id:string|null;created_at:string;expires_at:string;signed_at:string|null;signature:Json|null;paper_content:string|null}
        Insert:{id:string;reservation_id:string;status:string;approved_by:string;request:Json;baseline:Json;document:Json;expires_at:string}
        Update:{status?:string}
        Relationships:[]
      }
      partner_vehicle_assignments: {
        Row: {operation_id:string;reservation_id:string;vehicle_key:string;starts_at:string;ends_at:string;vehicle:Json;active:boolean;assigned_by:string;assigned_at:string;released_at:string|null}
        Insert: {operation_id:string;reservation_id:string;vehicle_key:string;starts_at:string;ends_at:string;vehicle:Json;active?:boolean;assigned_by:string;assigned_at?:string;released_at?:string|null}
        Update: {active?:boolean;released_at?:string|null}
        Relationships: []
      }
      reservations: {
        Row: {
          partner_operation_id: string | null
          actual_vehicle: Json | null
          fleet_vehicle_id: string | null
          franchise_assurance_amount: number
          contract_prepared_at: string | null
          staff_creation_key: string | null
          staff_creation_request: Json | null
          booking_reference: string
          cancelled_at: string | null
          channel: Database["public"]["Enums"]["booking_channel"]
          confirmed_at: string | null
          checkout_payment_key: string
          created_at: string
          created_by: string | null
          customer_id: string
          customer_message: string | null
          daily_rate_locked: number
          delivery_fee: number
          delivery_address: string | null
          discount_amount: number
          flight_number: string | null
          hold_expires_at: string | null
          id: string
          internal_notes: string | null
          locale: string
          payment_mode: string | null
          pickup_at: string
          pickup_location: string
          pricing_snapshot: Json
          public_token: string
          required_advance: number
          return_at: string
          return_location: string
          selected_options: Json
          status: Database["public"]["Enums"]["reservation_status"]
          total_amount: number
          updated_at: string
          updated_by: string | null
          vehicle_id: string
        }
        Insert: {
          staff_creation_key?: string | null
          contract_prepared_at?: string | null
          staff_creation_request?: Json | null
          booking_reference?: string
          cancelled_at?: string | null
          channel?: Database["public"]["Enums"]["booking_channel"]
          confirmed_at?: string | null
          checkout_payment_key?: string
          created_at?: string
          created_by?: string | null
          customer_id: string
          customer_message?: string | null
          daily_rate_locked: number
          delivery_fee?: number
          delivery_address?: string | null
          discount_amount?: number
          flight_number?: string | null
          hold_expires_at?: string | null
          id?: string
          internal_notes?: string | null
          locale?: string
          payment_mode?: string | null
          pickup_at: string
          pickup_location: string
          franchise_assurance_amount?: number
          pricing_snapshot?: Json
          public_token?: string
          required_advance?: number
          return_at: string
          return_location: string
          selected_options?: Json
          status?: Database["public"]["Enums"]["reservation_status"]
          total_amount: number
          updated_at?: string
          updated_by?: string | null
          vehicle_id: string
        }
        Update: {
          staff_creation_key?: string | null
          contract_prepared_at?: string | null
          staff_creation_request?: Json | null
          booking_reference?: string
          cancelled_at?: string | null
          channel?: Database["public"]["Enums"]["booking_channel"]
          confirmed_at?: string | null
          checkout_payment_key?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string
          customer_message?: string | null
          daily_rate_locked?: number
          delivery_fee?: number
          delivery_address?: string | null
          discount_amount?: number
          flight_number?: string | null
          hold_expires_at?: string | null
          id?: string
          internal_notes?: string | null
          locale?: string
          payment_mode?: string | null
          pickup_at?: string
          pickup_location?: string
          franchise_assurance_amount?: number
          pricing_snapshot?: Json
          public_token?: string
          required_advance?: number
          return_at?: string
          return_location?: string
          selected_options?: Json
          status?: Database["public"]["Enums"]["reservation_status"]
          total_amount?: number
          updated_at?: string
          updated_by?: string | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_blocks: {
        Row: {
          created_at: string
          created_by: string
          ends_at: string
          id: string
          reason: string
          starts_at: string
          vehicle_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          ends_at: string
          id?: string
          reason: string
          starts_at: string
          vehicle_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          ends_at?: string
          id?: string
          reason?: string
          starts_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_blocks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_blocks_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicles: {
        Row: {
          air_conditioning: boolean
          brand: string
          category: string
          color: string | null
          conditions_ar: string | null
          conditions_en: string | null
          conditions_fr: string | null
          created_at: string
          created_by: string | null
          daily_rate: number
          description_ar: string | null
          description_en: string | null
          description_fr: string | null
          display_order: number
          doors: number
          extra_km_rate: number
          fuel: Database["public"]["Enums"]["fuel_type"]
          id: string
          image_url: string | null
          included_km: number
          is_demo: boolean
          luggage: number
          model: string
          production_year: number | null
          registration_number: string
          seats: number
          security_deposit: number
          slug: string
          status: Database["public"]["Enums"]["vehicle_status"]
          transmission: Database["public"]["Enums"]["transmission_type"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          air_conditioning?: boolean
          brand: string
          category: string
          color?: string | null
          conditions_ar?: string | null
          conditions_en?: string | null
          conditions_fr?: string | null
          created_at?: string
          created_by?: string | null
          daily_rate: number
          description_ar?: string | null
          description_en?: string | null
          description_fr?: string | null
          display_order?: number
          doors?: number
          extra_km_rate?: number
          fuel: Database["public"]["Enums"]["fuel_type"]
          id?: string
          image_url?: string | null
          included_km?: number
          is_demo?: boolean
          luggage?: number
          model: string
          production_year?: number | null
          registration_number: string
          seats: number
          security_deposit?: number
          slug: string
          status?: Database["public"]["Enums"]["vehicle_status"]
          transmission: Database["public"]["Enums"]["transmission_type"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          air_conditioning?: boolean
          brand?: string
          category?: string
          color?: string | null
          conditions_ar?: string | null
          conditions_en?: string | null
          conditions_fr?: string | null
          created_at?: string
          created_by?: string | null
          daily_rate?: number
          description_ar?: string | null
          description_en?: string | null
          description_fr?: string | null
          display_order?: number
          doors?: number
          extra_km_rate?: number
          fuel?: Database["public"]["Enums"]["fuel_type"]
          id?: string
          image_url?: string | null
          included_km?: number
          is_demo?: boolean
          luggage?: number
          model?: string
          production_year?: number | null
          registration_number?: string
          seats?: number
          security_deposit?: number
          slug?: string
          status?: Database["public"]["Enums"]["vehicle_status"]
          transmission?: Database["public"]["Enums"]["transmission_type"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      reservation_financials: {
        Row: {
          booking_reference: string | null
          paid_amount: number | null
          remaining_amount: number | null
          reservation_id: string | null
          total_amount: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      assign_partner_vehicle: {Args:{p_actor:string;p_operation:string;p_reservation:string;p_expected_updated_at:string;p_vehicle:Json};Returns:Json}
      release_partner_vehicle: {Args:{p_actor:string;p_operation:string};Returns:Json}
      collect_staff_payment: { Args: { p_request:Json }; Returns: string }
      manage_franchise_assurance: { Args: { p_request:Json }; Returns: string }
      manage_payment_adjustment: { Args: { p_request:Json }; Returns: string }
      manage_payment_adjustment_v2: { Args: { p_request:Json }; Returns: string }
      verify_staff_transfer: { Args: { p_payment:string; p_accept:boolean; p_reason:string }; Returns: string }
      server_update_rental_status: { Args: {p_actor:string;p_reservation_id:string;p_status:Database['public']['Enums']['reservation_status'];p_internal_notes:string|null};Returns:{reservation_id:string}[] }
      manage_signed_extension: {Args:{p_actor:string|null;p_action:string;p_request:Json;p_document?:Json};Returns:Json}
      reserve_rental_return: {Args:{p_actor:string;p_reservation:string;p_inspection:string;p_expected:Json|null;p_action?:string};Returns:Json}
      create_staff_reservation: {
        Args: { p_actor: string; p_request: Json; p_quote: Json }
        Returns: { id: string; reference: string; status: Database['public']['Enums']['reservation_status'] }[]
      }
      amend_staff_reservation: {
        Args: { p_actor:string; p_request:Json; p_quote:Json; p_paid:number }
        Returns: Json
      }
      freeze_reservation_contract: {
        Args: { p_id:string; p_token:string }
        Returns: boolean
      }
      activate_staff_invitation: { Args: never; Returns: string }
      create_public_reservation_once: {
        Args: {p_request_key:string;p_request_hash:string;p_request:Json}
        Returns: {reservation_id:string;public_token:string;booking_reference:string;hold_expires_at:string;payment_amount:number;payment_mode:string;checkout_method:string|null}[]
      }
      create_public_reservation: {
        Args: {
          p_customer_email: string
          p_customer_message: string
          p_customer_name: string
          p_customer_phone: string
          p_daily_rate: number
          p_delivery_address: string
          p_delivery_fee: number
          p_flight_number: string
          p_hold_expires_at: string
          p_locale: string
          p_payment_mode: string
          p_pickup_at: string
          p_pickup_location: string
          p_pricing_snapshot: Json
          p_required_advance: number
          p_return_at: string
          p_return_location: string
          p_selected_options: Json
          p_total_amount: number
          p_vehicle_id: string
        }
        Returns: {
          booking_reference: string
          hold_expires_at: string
          public_token: string
          reservation_id: string
        }[]
      }
      finalize_demo_payment: {
        Args: {
          p_idempotency_key: string
          p_outcome: string
          p_public_token: string
          p_reservation_id: string
        }
        Returns: {
          booking_reference: string
          paid_amount: number
          payment_status: string
        }[]
      }
      record_manual_payment: {
        Args: {
          p_amount: number
          p_method: Database["public"]["Enums"]["payment_method"]
          p_reservation_id: string
        }
        Returns: {
          amount: number
          booking_reference: string
          method: Database["public"]["Enums"]["payment_method"]
          payment_id: string
          received_at: string
        }[]
      }
      staff_update_reservation: {
        Args: {
          p_internal_notes: string | null
          p_reservation_id: string
          p_status: Database["public"]["Enums"]["reservation_status"] | null
        }
        Returns: { reservation_id: string }[]
      }
      is_active_staff: { Args: never; Returns: boolean }
      is_owner: { Args: never; Returns: boolean }
      log_staff_access_reset: {
        Args: { p_target_id: string }
        Returns: boolean
      }
      manage_staff_account: {
        Args: {
          p_action: string
          p_reason?: string | null
          p_target_id: string
        }
        Returns: boolean
      }
      register_staff_invitation: {
        Args: {
          p_auth_user_id: string
          p_email: string
          p_expires_at: string
          p_full_name: string
        }
        Returns: string
      }
      renew_staff_invitation: {
        Args: {
          p_expires_at: string
          p_target_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      booking_channel: "website" | "whatsapp" | "phone" | "in_person"
      customer_status: "normal" | "trusted" | "watchlist" | "blocked"
      fuel_type: "gasoline" | "diesel" | "hybrid" | "electric"
      payment_direction: "payment" | "refund"
      payment_method: "cash" | "bank_transfer" | "card_terminal" | "online"
      payment_status: "pending" | "completed" | "failed" | "cancelled"
      reservation_status:
        | "pending"
        | "confirmed"
        | "in_progress"
        | "completed"
        | "cancelled"
      staff_role: "owner" | "receptionist"
      transmission_type: "manual" | "automatic"
      vehicle_status: "active" | "maintenance" | "inactive"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      booking_channel: ["website", "whatsapp", "phone", "in_person"],
      customer_status: ["normal", "trusted", "watchlist", "blocked"],
      fuel_type: ["gasoline", "diesel", "hybrid", "electric"],
      payment_direction: ["payment", "refund"],
      payment_method: ["cash", "bank_transfer", "card_terminal", "online"],
      payment_status: ["pending", "completed", "failed", "cancelled"],
      reservation_status: [
        "pending",
        "confirmed",
        "in_progress",
        "completed",
        "cancelled",
      ],
      staff_role: ["owner", "receptionist"],
      transmission_type: ["manual", "automatic"],
      vehicle_status: ["active", "maintenance", "inactive"],
    },
  },
} as const
