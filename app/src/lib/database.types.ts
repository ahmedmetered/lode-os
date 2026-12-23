// Made from the database (db/schema.sql and db/updates) with: npx supabase gen types typescript --db-url <address> --schema public
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      announcements: {
        Row: {
          body: string;
          course_id: number;
          created_at: string;
          id: number;
          posted_at: string;
          source_key: string;
          title: string;
          url: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string;
          course_id: number;
          created_at?: string;
          id?: never;
          posted_at: string;
          source_key: string;
          title: string;
          url?: string;
          user_id: string;
        };
        Update: {
          body?: string;
          course_id?: number;
          created_at?: string;
          id?: never;
          posted_at?: string;
          source_key?: string;
          title?: string;
          url?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "announcements_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "announcements_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      answers_waiting: {
        Row: {
          answer: string;
          created_at: string;
          question_id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answer: string;
          created_at?: string;
          question_id: number;
          user_id?: string;
        };
        Update: {
          answer?: string;
          created_at?: string;
          question_id?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "answers_waiting_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: true;
            referencedRelation: "questions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "answers_waiting_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      claude_codes: {
        Row: {
          challenge: string;
          client_id: string;
          code_hash: string;
          expires_at: string;
          redirect_uri: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          challenge: string;
          client_id: string;
          code_hash: string;
          expires_at: string;
          redirect_uri: string;
          user_id: string;
        };
        Update: {
          challenge?: string;
          client_id?: string;
          code_hash?: string;
          expires_at?: string;
          redirect_uri?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "claude_codes_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      claude_connections: {
        Row: {
          access_expires: string;
          access_hash: string;
          client_id: string;
          created_at: string;
          id: string;
          last_used_at: string;
          previous_hash: string | null;
          refresh_expires: string;
          refresh_hash: string;
          rotated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          access_expires: string;
          access_hash: string;
          client_id: string;
          created_at?: string;
          id?: string;
          last_used_at?: string;
          previous_hash?: string | null;
          refresh_expires: string;
          refresh_hash: string;
          rotated_at?: string;
          user_id: string;
        };
        Update: {
          access_expires?: string;
          access_hash?: string;
          client_id?: string;
          created_at?: string;
          id?: string;
          last_used_at?: string;
          previous_hash?: string | null;
          refresh_expires?: string;
          refresh_hash?: string;
          rotated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "claude_connections_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      course_files: {
        Row: {
          course_id: number;
          created_at: string;
          file_path: string;
          folder: string;
          id: number;
          name: string;
          source_key: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          course_id: number;
          created_at?: string;
          file_path: string;
          folder?: string;
          id?: never;
          name: string;
          source_key: string;
          user_id: string;
        };
        Update: {
          course_id?: number;
          created_at?: string;
          file_path?: string;
          folder?: string;
          id?: never;
          name?: string;
          source_key?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "course_files_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "course_files_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      courses: {
        Row: {
          cfu: number | null;
          code: string;
          color: string;
          created_at: string;
          end_date: string | null;
          id: number;
          language: string;
          professor: string;
          source_key: string | null;
          spoken_language: string | null;
          start_date: string;
          title: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          cfu?: number | null;
          code: string;
          color?: string;
          created_at?: string;
          end_date?: string | null;
          id?: never;
          language?: string;
          professor?: string;
          source_key?: string | null;
          spoken_language?: string | null;
          start_date: string;
          title: string;
          user_id?: string;
        };
        Update: {
          cfu?: number | null;
          code?: string;
          color?: string;
          created_at?: string;
          end_date?: string | null;
          id?: never;
          language?: string;
          professor?: string;
          source_key?: string | null;
          spoken_language?: string | null;
          start_date?: string;
          title?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "courses_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      deadlines: {
        Row: {
          course_id: number | null;
          created_at: string;
          date: string;
          id: number;
          lecture_id: number | null;
          source_key: string | null;
          source_text: string;
          status: string;
          time: string;
          title: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          course_id?: number | null;
          created_at?: string;
          date: string;
          id?: never;
          lecture_id?: number | null;
          source_key?: string | null;
          source_text?: string;
          status?: string;
          time?: string;
          title: string;
          user_id?: string;
        };
        Update: {
          course_id?: number | null;
          created_at?: string;
          date?: string;
          id?: never;
          lecture_id?: number | null;
          source_key?: string | null;
          source_text?: string;
          status?: string;
          time?: string;
          title?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "deadlines_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deadlines_lecture_id_fkey";
            columns: ["lecture_id"];
            isOneToOne: false;
            referencedRelation: "lectures";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deadlines_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      documents: {
        Row: {
          brief: string;
          course_id: number | null;
          created_at: string;
          id: number;
          kind: string;
          language: string;
          research_id: number | null;
          sections: NonNullable<Json>;
          sources: NonNullable<Json>;
          title: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          brief?: string;
          course_id?: number | null;
          created_at?: string;
          id?: never;
          kind: string;
          language?: string;
          research_id?: number | null;
          sections?: NonNullable<Json>;
          sources?: NonNullable<Json>;
          title: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          brief?: string;
          course_id?: number | null;
          created_at?: string;
          id?: never;
          kind?: string;
          language?: string;
          research_id?: number | null;
          sections?: NonNullable<Json>;
          sources?: NonNullable<Json>;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "documents_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "documents_research_id_fkey";
            columns: ["research_id"];
            isOneToOne: false;
            referencedRelation: "research_briefs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "documents_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      exam_packs: {
        Row: {
          course_id: number;
          created_at: string;
          error: string;
          id: number;
          mock: NonNullable<Json>;
          papers: NonNullable<Json>;
          state: string;
          topics: NonNullable<Json>;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          course_id: number;
          created_at?: string;
          error?: string;
          id?: never;
          mock?: NonNullable<Json>;
          papers?: NonNullable<Json>;
          state?: string;
          topics?: NonNullable<Json>;
          user_id: string;
        };
        Update: {
          course_id?: number;
          created_at?: string;
          error?: string;
          id?: never;
          mock?: NonNullable<Json>;
          papers?: NonNullable<Json>;
          state?: string;
          topics?: NonNullable<Json>;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "exam_packs_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "exam_packs_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      exams: {
        Row: {
          course_id: number | null;
          date: string;
          enrolled: boolean | null;
          enrolled_checked: string | null;
          id: number;
          kind: string;
          notes: string;
          registration_closes: string | null;
          registration_opens: string | null;
          room: string;
          time: string;
          title: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          course_id?: number | null;
          date: string;
          enrolled?: boolean | null;
          enrolled_checked?: string | null;
          id?: never;
          kind?: string;
          notes?: string;
          registration_closes?: string | null;
          registration_opens?: string | null;
          room?: string;
          time?: string;
          title: string;
          user_id?: string;
        };
        Update: {
          course_id?: number | null;
          date?: string;
          enrolled?: boolean | null;
          enrolled_checked?: string | null;
          id?: never;
          kind?: string;
          notes?: string;
          registration_closes?: string | null;
          registration_opens?: string | null;
          room?: string;
          time?: string;
          title?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "exams_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "exams_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      flashcards: {
        Row: {
          back: string;
          course_id: number;
          created_at: string;
          difficulty: number;
          due: string;
          elapsed_days: number;
          front: string;
          fsrs: Json | null;
          id: number;
          lapses: number;
          last_review: string | null;
          learning_steps: number;
          lecture_id: number | null;
          ref: string;
          reps: number;
          scheduled_days: number;
          source: string;
          stability: number;
          state: number;
          suspended: boolean;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          back: string;
          course_id: number;
          created_at?: string;
          difficulty?: number;
          due?: string;
          elapsed_days?: number;
          front: string;
          fsrs?: Json | null;
          id?: never;
          lapses?: number;
          last_review?: string | null;
          learning_steps?: number;
          lecture_id?: number | null;
          ref?: string;
          reps?: number;
          scheduled_days?: number;
          source?: string;
          stability?: number;
          state?: number;
          suspended?: boolean;
          user_id?: string;
        };
        Update: {
          back?: string;
          course_id?: number;
          created_at?: string;
          difficulty?: number;
          due?: string;
          elapsed_days?: number;
          front?: string;
          fsrs?: Json | null;
          id?: never;
          lapses?: number;
          last_review?: string | null;
          learning_steps?: number;
          lecture_id?: number | null;
          ref?: string;
          reps?: number;
          scheduled_days?: number;
          source?: string;
          stability?: number;
          state?: number;
          suspended?: boolean;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "flashcards_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flashcards_lecture_id_fkey";
            columns: ["lecture_id"];
            isOneToOne: false;
            referencedRelation: "lectures";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flashcards_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      glossaries: {
        Row: {
          course_id: number;
          created_at: string;
          error: string;
          lecture_id: number;
          state: string;
          terms: NonNullable<Json>;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          course_id: number;
          created_at?: string;
          error?: string;
          lecture_id: number;
          state?: string;
          terms?: NonNullable<Json>;
          user_id: string;
        };
        Update: {
          course_id?: number;
          created_at?: string;
          error?: string;
          lecture_id?: number;
          state?: string;
          terms?: NonNullable<Json>;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "glossaries_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "glossaries_lecture_id_fkey";
            columns: ["lecture_id"];
            isOneToOne: true;
            referencedRelation: "lectures";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "glossaries_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      lectures: {
        Row: {
          course_id: number;
          created_at: string;
          date: string;
          errors: NonNullable<Json>;
          id: number;
          message: string;
          notes_md: string | null;
          notes_original: string | null;
          ord: number;
          pages: number | null;
          progress: number | null;
          rewrite: boolean;
          search: unknown;
          slides: NonNullable<Json>;
          source: string;
          state: string;
          title: string;
          transcript: string | null;
          updated_at: string;
          user_id: string;
          week: number;
          writer: string;
          written_by: string;
        };
        ComputedFields: never;
        Insert: {
          course_id: number;
          created_at?: string;
          date: string;
          errors?: NonNullable<Json>;
          id?: never;
          message?: string;
          notes_md?: string | null;
          notes_original?: string | null;
          ord: number;
          pages?: number | null;
          progress?: number | null;
          rewrite?: boolean;
          search?: never;
          slides?: NonNullable<Json>;
          source?: string;
          state: string;
          title?: string;
          transcript?: string | null;
          updated_at?: string;
          user_id?: string;
          week: number;
          writer?: string;
          written_by?: string;
        };
        Update: {
          course_id?: number;
          created_at?: string;
          date?: string;
          errors?: NonNullable<Json>;
          id?: never;
          message?: string;
          notes_md?: string | null;
          notes_original?: string | null;
          ord?: number;
          pages?: number | null;
          progress?: number | null;
          rewrite?: boolean;
          search?: never;
          slides?: NonNullable<Json>;
          source?: string;
          state?: string;
          title?: string;
          transcript?: string | null;
          updated_at?: string;
          user_id?: string;
          week?: number;
          writer?: string;
          written_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lectures_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lectures_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      libretto: {
        Row: {
          cfu: number;
          course_id: number | null;
          created_at: string;
          grade: number | null;
          id: number;
          lode: boolean;
          name: string;
          passed_on: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          cfu: number;
          course_id?: number | null;
          created_at?: string;
          grade?: number | null;
          id?: never;
          lode?: boolean;
          name: string;
          passed_on?: string | null;
          user_id?: string;
        };
        Update: {
          cfu?: number;
          course_id?: number | null;
          created_at?: string;
          grade?: number | null;
          id?: never;
          lode?: boolean;
          name?: string;
          passed_on?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "libretto_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "libretto_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      oral_sessions: {
        Row: {
          answers: NonNullable<Json>;
          average: number | null;
          course_id: number;
          created_at: string;
          current: number;
          finished_at: string | null;
          followup_q: string | null;
          grade: number | null;
          id: number;
          language: string;
          lecture_id: number | null;
          lode: boolean;
          questions: NonNullable<Json>;
          state: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answers?: NonNullable<Json>;
          average?: number | null;
          course_id: number;
          created_at?: string;
          current?: number;
          finished_at?: string | null;
          followup_q?: string | null;
          grade?: number | null;
          id?: never;
          language?: string;
          lecture_id?: number | null;
          lode?: boolean;
          questions: NonNullable<Json>;
          state?: string;
          user_id?: string;
        };
        Update: {
          answers?: NonNullable<Json>;
          average?: number | null;
          course_id?: number;
          created_at?: string;
          current?: number;
          finished_at?: string | null;
          followup_q?: string | null;
          grade?: number | null;
          id?: never;
          language?: string;
          lecture_id?: number | null;
          lode?: boolean;
          questions?: NonNullable<Json>;
          state?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "oral_sessions_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "oral_sessions_lecture_id_fkey";
            columns: ["lecture_id"];
            isOneToOne: false;
            referencedRelation: "lectures";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "oral_sessions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      past_papers: {
        Row: {
          course_id: number;
          created_at: string;
          file_path: string;
          id: number;
          name: string;
          source_key: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          course_id: number;
          created_at?: string;
          file_path: string;
          id?: never;
          name: string;
          source_key?: string | null;
          user_id?: string;
        };
        Update: {
          course_id?: number;
          created_at?: string;
          file_path?: string;
          id?: never;
          name?: string;
          source_key?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "past_papers_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "past_papers_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      pdf_files: {
        Row: {
          ai_error: string;
          ai_pages: number;
          ai_started: string | null;
          course_id: number;
          created_at: string;
          file_path: string;
          has_text: boolean;
          id: number;
          kind: string;
          name: string;
          pages: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          ai_error?: string;
          ai_pages?: number;
          ai_started?: string | null;
          course_id: number;
          created_at?: string;
          file_path: string;
          has_text?: boolean;
          id?: never;
          kind: string;
          name: string;
          pages?: number;
          user_id: string;
        };
        Update: {
          ai_error?: string;
          ai_pages?: number;
          ai_started?: string | null;
          course_id?: number;
          created_at?: string;
          file_path?: string;
          has_text?: boolean;
          id?: never;
          kind?: string;
          name?: string;
          pages?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pdf_files_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pdf_files_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      pdf_pages: {
        Row: {
          course_id: number;
          file_id: number;
          page: number;
          search: unknown;
          text: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          course_id: number;
          file_id: number;
          page: number;
          search?: never;
          text: string;
          user_id: string;
        };
        Update: {
          course_id?: number;
          file_id?: number;
          page?: number;
          search?: never;
          text?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pdf_pages_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pdf_pages_file_id_fkey";
            columns: ["file_id"];
            isOneToOne: false;
            referencedRelation: "pdf_files";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pdf_pages_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          calendar_token: string;
          daily_minutes: number;
          extension_token_hash: string | null;
          graduation_scale: number;
          id: string;
          locale: string;
          study_days: string;
        };
        ComputedFields: never;
        Insert: {
          calendar_token?: string;
          daily_minutes?: number;
          extension_token_hash?: string | null;
          graduation_scale?: number;
          id: string;
          locale?: string;
          study_days?: string;
        };
        Update: {
          calendar_token?: string;
          daily_minutes?: number;
          extension_token_hash?: string | null;
          graduation_scale?: number;
          id?: string;
          locale?: string;
          study_days?: string;
        };
        Relationships: [];
      };
      question_attempts: {
        Row: {
          answer: string;
          created_at: string;
          feedback: string;
          from_photo: boolean;
          grade: number | null;
          id: number;
          question_id: number;
          score: number;
          steps: NonNullable<Json>;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answer: string;
          created_at?: string;
          feedback?: string;
          from_photo?: boolean;
          grade?: number | null;
          id?: never;
          question_id: number;
          score: number;
          steps?: NonNullable<Json>;
          user_id?: string;
        };
        Update: {
          answer?: string;
          created_at?: string;
          feedback?: string;
          from_photo?: boolean;
          grade?: number | null;
          id?: never;
          question_id?: number;
          score?: number;
          steps?: NonNullable<Json>;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "question_attempts_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "questions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "question_attempts_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      questions: {
        Row: {
          answer: string;
          course_id: number;
          created_at: string;
          exam_pack_id: number | null;
          id: number;
          kind: string;
          lecture_id: number | null;
          options: Json | null;
          prompt: string;
          ref: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answer: string;
          course_id: number;
          created_at?: string;
          exam_pack_id?: number | null;
          id?: never;
          kind?: string;
          lecture_id?: number | null;
          options?: Json | null;
          prompt: string;
          ref?: string;
          user_id?: string;
        };
        Update: {
          answer?: string;
          course_id?: number;
          created_at?: string;
          exam_pack_id?: number | null;
          id?: never;
          kind?: string;
          lecture_id?: number | null;
          options?: Json | null;
          prompt?: string;
          ref?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "questions_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "questions_exam_pack_id_fkey";
            columns: ["exam_pack_id"];
            isOneToOne: false;
            referencedRelation: "exam_packs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "questions_lecture_id_fkey";
            columns: ["lecture_id"];
            isOneToOne: false;
            referencedRelation: "lectures";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "questions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      research_briefs: {
        Row: {
          brief: Json | null;
          course_id: number | null;
          created_at: string;
          id: number;
          kind: string;
          question: string;
          sources: NonNullable<Json>;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          brief?: Json | null;
          course_id?: number | null;
          created_at?: string;
          id?: never;
          kind?: string;
          question: string;
          sources?: NonNullable<Json>;
          user_id?: string;
        };
        Update: {
          brief?: Json | null;
          course_id?: number | null;
          created_at?: string;
          id?: never;
          kind?: string;
          question?: string;
          sources?: NonNullable<Json>;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "research_briefs_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "research_briefs_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      slots: {
        Row: {
          course_id: number;
          end: string;
          id: number;
          room: string;
          start: string;
          user_id: string;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          course_id: number;
          end: string;
          id?: never;
          room?: string;
          start: string;
          user_id?: string;
          weekday: number;
        };
        Update: {
          course_id?: number;
          end?: string;
          id?: never;
          room?: string;
          start?: string;
          user_id?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "slots_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "slots_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      study_sessions: {
        Row: {
          course_id: number;
          created_at: string;
          current: number;
          finished_at: string | null;
          id: number;
          minutes: number;
          steps: NonNullable<Json>;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          course_id: number;
          created_at?: string;
          current?: number;
          finished_at?: string | null;
          id?: never;
          minutes: number;
          steps: NonNullable<Json>;
          user_id?: string;
        };
        Update: {
          course_id?: number;
          created_at?: string;
          current?: number;
          finished_at?: string | null;
          id?: never;
          minutes?: number;
          steps?: NonNullable<Json>;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "study_sessions_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "study_sessions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      study_tasks: {
        Row: {
          course_id: number | null;
          date: string;
          done: boolean;
          exam_id: number | null;
          id: number;
          kind: string;
          lecture_id: number | null;
          minutes: number;
          title: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          course_id?: number | null;
          date: string;
          done?: boolean;
          exam_id?: number | null;
          id?: never;
          kind: string;
          lecture_id?: number | null;
          minutes: number;
          title: string;
          user_id?: string;
        };
        Update: {
          course_id?: number | null;
          date?: string;
          done?: boolean;
          exam_id?: number | null;
          id?: never;
          kind?: string;
          lecture_id?: number | null;
          minutes?: number;
          title?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "study_tasks_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "study_tasks_exam_id_fkey";
            columns: ["exam_id"];
            isOneToOne: false;
            referencedRelation: "exams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "study_tasks_lecture_id_fkey";
            columns: ["lecture_id"];
            isOneToOne: false;
            referencedRelation: "lectures";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "study_tasks_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      transcript_links: {
        Row: {
          another: boolean;
          course_id: number;
          date: string;
          expires_at: string;
          slides: NonNullable<Json>;
          token_hash: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          another?: boolean;
          course_id: number;
          date: string;
          expires_at: string;
          slides?: NonNullable<Json>;
          token_hash: string;
          user_id: string;
        };
        Update: {
          another?: boolean;
          course_id?: number;
          date?: string;
          expires_at?: string;
          slides?: NonNullable<Json>;
          token_hash?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "transcript_links_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transcript_links_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      writing_reviews: {
        Row: {
          brief_id: number | null;
          created_at: string;
          draft: string;
          id: number;
          review: NonNullable<Json>;
          title: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          brief_id?: number | null;
          created_at?: string;
          draft: string;
          id?: never;
          review: NonNullable<Json>;
          title?: string;
          user_id?: string;
        };
        Update: {
          brief_id?: number | null;
          created_at?: string;
          draft?: string;
          id?: never;
          review?: NonNullable<Json>;
          title?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "writing_reviews_brief_id_fkey";
            columns: ["brief_id"];
            isOneToOne: false;
            referencedRelation: "research_briefs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "writing_reviews_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      move_course_start: {
        Args: { p_course: number; p_start: string; p_user: string };
        Returns: number;
      };
      rotate_claude_token: {
        Args: {
          p_access: string;
          p_access_expires: string;
          p_client: string;
          p_old: string;
          p_refresh: string;
          p_refresh_expires: string;
        };
        Returns: boolean;
      };
      search_notes: {
        Args: { p_course?: number; p_query: string };
        Returns: {
          course_id: number;
          date: string;
          lecture_id: number;
          ord: number;
          rank: number;
          snippet: string;
          week: number;
        }[];
      };
      search_pdf_pages: {
        Args: { p_course: number; p_limit?: number; p_query: string };
        Returns: {
          file_id: number;
          kind: string;
          name: string;
          page: number;
          rank: number;
          text: string;
        }[];
      };
      unread_pdfs: {
        Args: { p_limit: number };
        Returns: {
          course_id: number;
          file_path: string;
          kind: string;
          name: string;
          user_id: string;
        }[];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
