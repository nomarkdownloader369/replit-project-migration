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
      assistant_activity: {
        Row: {
          action: string
          created_at: string
          id: string
          thread_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: string
          thread_id?: string | null
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          thread_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_activity_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "assistant_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_automations: {
        Row: {
          command: string
          created_at: string
          enabled: boolean
          id: string
          name: string
          recurrence: string
          scheduled_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          command: string
          created_at?: string
          enabled?: boolean
          id?: string
          name: string
          recurrence?: string
          scheduled_at: string
          updated_at?: string
          user_id: string
        }
        Update: {
          command?: string
          created_at?: string
          enabled?: boolean
          id?: string
          name?: string
          recurrence?: string
          scheduled_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      assistant_messages: {
        Row: {
          created_at: string
          id: string
          parts: NonNullable<Json>
          role: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          parts: NonNullable<Json>
          role: string
          thread_id: string
        }
        Update: {
          created_at?: string
          id?: string
          parts?: NonNullable<Json>
          role?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "assistant_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_tasks: {
        Row: {
          command: string
          created_at: string
          error: string | null
          execution_mode: string
          finished_at: string | null
          id: string
          kind: string
          logs: NonNullable<Json>
          started_at: string | null
          status: string
          thread_id: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          command: string
          created_at?: string
          error?: string | null
          execution_mode?: string
          finished_at?: string | null
          id?: string
          kind: string
          logs?: NonNullable<Json>
          started_at?: string | null
          status?: string
          thread_id?: string | null
          title: string
          user_id: string
        }
        Update: {
          command?: string
          created_at?: string
          error?: string | null
          execution_mode?: string
          finished_at?: string | null
          id?: string
          kind?: string
          logs?: NonNullable<Json>
          started_at?: string | null
          status?: string
          thread_id?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_tasks_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "assistant_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_threads: {
        Row: {
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      cloudfam_folders: {
        Row: {
          folder_id: number
          name: string
          parent_id: number | null
          synced_at: string
          total_files: number | null
        }
        ComputedFields: never
        Insert: {
          folder_id: number
          name: string
          parent_id?: number | null
          synced_at?: string
          total_files?: number | null
        }
        Update: {
          folder_id?: number
          name?: string
          parent_id?: number | null
          synced_at?: string
          total_files?: number | null
        }
        Relationships: []
      }
      cloudfam_import_failures: {
        Row: {
          attempts: number
          created_at: string
          file_code: string
          filename: string
          last_error: string
          next_retry_at: string | null
          resolved_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          file_code: string
          filename?: string
          last_error?: string
          next_retry_at?: string | null
          resolved_at?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          file_code?: string
          filename?: string
          last_error?: string
          next_retry_at?: string | null
          resolved_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      cloudfam_sync_runs: {
        Row: {
          already_imported: number
          cycle_complete: boolean
          error: string | null
          failed: number
          files_seen: number
          finished_at: string | null
          id: string
          new_videos: number
          pages_processed: number
          rate_limited: boolean
          retried: number
          skipped_non_video: number
          start_page: number
          started_at: string
          status: string
          trigger: string
        }
        ComputedFields: never
        Insert: {
          already_imported?: number
          cycle_complete?: boolean
          error?: string | null
          failed?: number
          files_seen?: number
          finished_at?: string | null
          id?: string
          new_videos?: number
          pages_processed?: number
          rate_limited?: boolean
          retried?: number
          skipped_non_video?: number
          start_page?: number
          started_at?: string
          status?: string
          trigger: string
        }
        Update: {
          already_imported?: number
          cycle_complete?: boolean
          error?: string | null
          failed?: number
          files_seen?: number
          finished_at?: string | null
          id?: string
          new_videos?: number
          pages_processed?: number
          rate_limited?: boolean
          retried?: number
          skipped_non_video?: number
          start_page?: number
          started_at?: string
          status?: string
          trigger?: string
        }
        Relationships: []
      }
      cloudfam_sync_state: {
        Row: {
          enabled: boolean
          id: number
          interval_hours: number
          last_run_at: string | null
          last_success_at: string | null
          lock_expires_at: string | null
          lock_token: string | null
          next_allowed_at: string | null
          resume_offset: number
          resume_page: number
          scheduler_owner: string
          total_files_seen: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          id?: number
          interval_hours?: number
          last_run_at?: string | null
          last_success_at?: string | null
          lock_expires_at?: string | null
          lock_token?: string | null
          next_allowed_at?: string | null
          resume_offset?: number
          resume_page?: number
          scheduler_owner?: string
          total_files_seen?: number
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          id?: number
          interval_hours?: number
          last_run_at?: string | null
          last_success_at?: string | null
          lock_expires_at?: string | null
          lock_token?: string | null
          next_allowed_at?: string | null
          resume_offset?: number
          resume_page?: number
          scheduler_owner?: string
          total_files_seen?: number
          updated_at?: string
        }
        Relationships: []
      }
      contact_conversations: {
        Row: {
          admin_unread: number
          created_at: string
          id: string
          kind: string
          last_message: string
          sender_hash: string
          sender_name: string
          sender_unread: number
          subject: string
          thumbnail: string
          updated_at: string
          user_id: string | null
          video_id: string | null
          video_title: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          admin_unread?: number
          created_at?: string
          id?: string
          kind: string
          last_message?: string
          sender_hash: string
          sender_name: string
          sender_unread?: number
          subject: string
          thumbnail?: string
          updated_at?: string
          user_id?: string | null
          video_id?: string | null
          video_title?: string | null
          video_url?: string | null
        }
        Update: {
          admin_unread?: number
          created_at?: string
          id?: string
          kind?: string
          last_message?: string
          sender_hash?: string
          sender_name?: string
          sender_unread?: number
          subject?: string
          thumbnail?: string
          updated_at?: string
          user_id?: string | null
          video_id?: string | null
          video_title?: string | null
          video_url?: string | null
        }
        Relationships: []
      }
      contact_messages: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          role: string
          text: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          role: string
          text: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          role?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "contact_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      migration_identities: {
        Row: {
          auth_user_id: string | null
          claimed_at: string | null
          email: string
          original_user_id: string
          profile: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          claimed_at?: string | null
          email: string
          original_user_id: string
          profile?: NonNullable<Json>
        }
        Update: {
          auth_user_id?: string | null
          claimed_at?: string | null
          email?: string
          original_user_id?: string
          profile?: NonNullable<Json>
        }
        Relationships: []
      }
      request_limits: {
        Row: {
          bucket: string
          hits: number
          subject: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          hits?: number
          subject: string
          window_start: string
        }
        Update: {
          bucket?: string
          hits?: number
          subject?: string
          window_start?: string
        }
        Relationships: []
      }
      support_activity: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          id: string
          target_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      video_metadata_jobs: {
        Row: {
          attempts: number
          completed_at: string | null
          created_at: string
          error: string | null
          fields: string[]
          id: string
          queue_source: string
          requested_by: string
          result: Json | null
          retry_at: string | null
          started_at: string | null
          status: string
          tags_enabled: boolean
          updated_at: string
          video_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          error?: string | null
          fields?: string[]
          id?: string
          queue_source?: string
          requested_by: string
          result?: Json | null
          retry_at?: string | null
          started_at?: string | null
          status?: string
          tags_enabled?: boolean
          updated_at?: string
          video_id: string
        }
        Update: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          error?: string | null
          fields?: string[]
          id?: string
          queue_source?: string
          requested_by?: string
          result?: Json | null
          retry_at?: string | null
          started_at?: string | null
          status?: string
          tags_enabled?: boolean
          updated_at?: string
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_metadata_jobs_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: true
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      video_metadata_state: {
        Row: {
          id: number
          lock_expires_at: string | null
          lock_token: string | null
          next_allowed_at: string | null
          pause_reason: string | null
          paused: boolean
        }
        ComputedFields: never
        Insert: {
          id: number
          lock_expires_at?: string | null
          lock_token?: string | null
          next_allowed_at?: string | null
          pause_reason?: string | null
          paused?: boolean
        }
        Update: {
          id?: number
          lock_expires_at?: string | null
          lock_token?: string | null
          next_allowed_at?: string | null
          pause_reason?: string | null
          paused?: boolean
        }
        Relationships: []
      }
      video_reports: {
        Row: {
          created_at: string
          id: string
          reason: string
          sender_hash: string
          status: string
          thumbnail: string
          video_id: string
          video_title: string
          video_url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reason: string
          sender_hash: string
          status?: string
          thumbnail?: string
          video_id: string
          video_title: string
          video_url: string
        }
        Update: {
          created_at?: string
          id?: string
          reason?: string
          sender_hash?: string
          status?: string
          thumbnail?: string
          video_id?: string
          video_title?: string
          video_url?: string
        }
        Relationships: []
      }
      videos: {
        Row: {
          additional_categories: string[]
          category: string
          created_at: string
          description: string
          description_ar: string
          duration: string
          embed_url: string
          id: string
          imported_at: string | null
          likes: number
          metadata_origin: string
          provider: string | null
          provider_file_code: string | null
          provider_file_id: number | null
          provider_size_bytes: number | null
          provider_stream_url: string | null
          provider_uploaded_at: string | null
          quality: string | null
          quality_source: string
          status: string
          tags: string[]
          thumbnail: string
          title: string
          title_ar: string
          views: number
        }
        ComputedFields: never
        Insert: {
          additional_categories?: string[]
          category?: string
          created_at?: string
          description?: string
          description_ar?: string
          duration?: string
          embed_url: string
          id: string
          imported_at?: string | null
          likes?: number
          metadata_origin?: string
          provider?: string | null
          provider_file_code?: string | null
          provider_file_id?: number | null
          provider_size_bytes?: number | null
          provider_stream_url?: string | null
          provider_uploaded_at?: string | null
          quality?: string | null
          quality_source?: string
          status?: string
          tags?: string[]
          thumbnail?: string
          title: string
          title_ar?: string
          views?: number
        }
        Update: {
          additional_categories?: string[]
          category?: string
          created_at?: string
          description?: string
          description_ar?: string
          duration?: string
          embed_url?: string
          id?: string
          imported_at?: string | null
          likes?: number
          metadata_origin?: string
          provider?: string | null
          provider_file_code?: string | null
          provider_file_id?: number | null
          provider_size_bytes?: number | null
          provider_stream_url?: string | null
          provider_uploaded_at?: string | null
          quality?: string | null
          quality_source?: string
          status?: string
          tags?: string[]
          thumbnail?: string
          title?: string
          title_ar?: string
          views?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      assistant_clear_conversation: {
        Args: { p_thread_id: string }
        Returns: undefined
      }
      assistant_create_task: {
        Args: {
          p_command: string
          p_confirmed: boolean
          p_id: string
          p_kind: string
          p_thread_id?: string
        }
        Returns: string
      }
      assistant_delete_automation: {
        Args: { p_confirmed: boolean; p_id: string }
        Returns: undefined
      }
      assistant_manage_thread: {
        Args: {
          p_action: string
          p_confirmed?: boolean
          p_id: string
          p_title?: string
        }
        Returns: undefined
      }
      assistant_save_automation: {
        Args: {
          p_command: string
          p_confirmed: boolean
          p_enabled: boolean
          p_id: string
          p_name: string
          p_recurrence: string
          p_scheduled_at: string
        }
        Returns: string
      }
      cloudfam_release_lock: { Args: { p_token: string }; Returns: undefined }
      cloudfam_try_lock: { Args: { p_ttl_seconds: number }; Returns: string }
      consume_rate_limit: {
        Args: {
          p_bucket: string
          p_limit: number
          p_subject: string
          p_window_seconds: number
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      metadata_release_lock: { Args: { p_token: string }; Returns: undefined }
      metadata_try_lock: { Args: Record<PropertyKey, never>; Returns: string }
      queue_imported_metadata: {
        Args: { p_video_id: string }
        Returns: boolean
      }
      support_admin_read: { Args: { p_id: string }; Returns: undefined }
      support_create_contact: {
        Args: {
          p_hash: string
          p_kind: string
          p_name: string
          p_subject: string
          p_text: string
          p_thumbnail?: string
          p_user?: string
          p_video_id?: string
          p_video_title?: string
          p_video_url?: string
        }
        Returns: string
      }
      support_report_action: {
        Args: { p_action: string; p_confirmed?: boolean; p_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "user"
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
      app_role: ["admin", "user"],
    },
  },
} as const
