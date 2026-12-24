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
      agent_logs: {
        Row: {
          created_at: string
          id: string
          input: Json | null
          ok: boolean
          output: string | null
          project_id: string
          tool: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          input?: Json | null
          ok?: boolean
          output?: string | null
          project_id: string
          tool: string
        }
        Update: {
          created_at?: string
          id?: string
          input?: Json | null
          ok?: boolean
          output?: string | null
          project_id?: string
          tool?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_logs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      android_builds: {
        Row: {
          artifact_id: number | null
          branch: string | null
          created_at: string
          id: string
          logs: string | null
          project_id: string
          run_id: number | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          artifact_id?: number | null
          branch?: string | null
          created_at?: string
          id?: string
          logs?: string | null
          project_id: string
          run_id?: number | null
          status?: string
          updated_at?: string
        }
        Update: {
          artifact_id?: number | null
          branch?: string | null
          created_at?: string
          id?: string
          logs?: string | null
          project_id?: string
          run_id?: number | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "android_builds_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      builder_jobs: {
        Row: {
          approved_at: string | null
          attempts: number
          created_at: string
          error: string | null
          id: string
          lease_token: string | null
          lease_until: string | null
          model_id: string
          model_provider: string
          partial_text: string
          plan: string
          progress: NonNullable<Json>
          project_id: string
          prompt: string
          runtime_errors: NonNullable<Json>
          snapshot: NonNullable<Json>
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          attempts?: number
          created_at?: string
          error?: string | null
          id?: string
          lease_token?: string | null
          lease_until?: string | null
          model_id?: string
          model_provider?: string
          partial_text?: string
          plan?: string
          progress?: NonNullable<Json>
          project_id: string
          prompt: string
          runtime_errors?: NonNullable<Json>
          snapshot?: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          attempts?: number
          created_at?: string
          error?: string | null
          id?: string
          lease_token?: string | null
          lease_until?: string | null
          model_id?: string
          model_provider?: string
          partial_text?: string
          plan?: string
          progress?: NonNullable<Json>
          project_id?: string
          prompt?: string
          runtime_errors?: NonNullable<Json>
          snapshot?: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "builder_jobs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      builder_lessons: {
        Row: {
          created_at: string
          error_signature: string
          id: string
          lesson: string
          occurrences: number
          project_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_signature: string
          id?: string
          lesson: string
          occurrences?: number
          project_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          error_signature?: string
          id?: string
          lesson?: string
          occurrences?: number
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "builder_lessons_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      builder_model_settings: {
        Row: {
          model_id: string
          ollama_url: string
          provider: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          model_id?: string
          ollama_url?: string
          provider?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          model_id?: string
          ollama_url?: string
          provider?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      builder_queue_state: {
        Row: {
          code: number | null
          id: boolean
          paused: boolean
          reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code?: number | null
          id?: boolean
          paused?: boolean
          reason?: string | null
          updated_at?: string
        }
        Update: {
          code?: number | null
          id?: boolean
          paused?: boolean
          reason?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          meta: Json | null
          project_id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          meta?: Json | null
          project_id: string
          role: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          meta?: Json | null
          project_id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      deployments: {
        Row: {
          files_snapshot: NonNullable<Json>
          id: string
          project_id: string
          slug: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          files_snapshot: NonNullable<Json>
          id?: string
          project_id: string
          slug: string
          status?: string
          updated_at?: string
        }
        Update: {
          files_snapshot?: NonNullable<Json>
          id?: string
          project_id?: string
          slug?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deployments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          id: string
          name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id: string
          name?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          name?: string | null
        }
        Relationships: []
      }
      project_files: {
        Row: {
          content: string
          file_path: string
          id: string
          project_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          file_path: string
          id?: string
          project_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          file_path?: string
          id?: string
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_files_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_versions: {
        Row: {
          created_at: string
          description: string
          files_snapshot: NonNullable<Json>
          id: string
          project_id: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          files_snapshot: NonNullable<Json>
          id?: string
          project_id: string
          version_number: number
        }
        Update: {
          created_at?: string
          description?: string
          files_snapshot?: NonNullable<Json>
          id?: string
          project_id?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "project_versions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          created_at: string
          description: string
          framework: string
          id: string
          name: string
          platform: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          framework?: string
          id?: string
          name: string
          platform?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          framework?: string
          id?: string
          name?: string
          platform?: string
          status?: string
          updated_at?: string
          user_id?: string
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      builder_drain_queue: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      builder_job_action: {
        Args: {
          _action: string
          _job_id?: string
          _project_id: string
          _prompt?: string
          _runtime_errors?: Json
        }
        Returns: string
      }
      claim_builder_job: {
        Args: { _job_id?: string }
        Returns: {
          approved_at: string | null
          attempts: number
          created_at: string
          error: string | null
          id: string
          lease_token: string | null
          lease_until: string | null
          model_id: string
          model_provider: string
          partial_text: string
          plan: string
          progress: NonNullable<Json>
          project_id: string
          prompt: string
          runtime_errors: NonNullable<Json>
          snapshot: NonNullable<Json>
          status: string
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "builder_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      local_builder_job_action: {
        Args: {
          _action: string
          _complete?: boolean
          _error?: string
          _job_id: string
          _lease_token?: string
          _partial_text?: string
          _plan?: string
          _progress?: Json
        }
        Returns: {
          approved_at: string | null
          attempts: number
          created_at: string
          error: string | null
          id: string
          lease_token: string | null
          lease_until: string | null
          model_id: string
          model_provider: string
          partial_text: string
          plan: string
          progress: NonNullable<Json>
          project_id: string
          prompt: string
          runtime_errors: NonNullable<Json>
          snapshot: NonNullable<Json>
          status: string
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "builder_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      owns_project: { Args: { _pid: string }; Returns: boolean }
      revise_builder_plan: {
        Args: { _job_id: string; _plan: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
