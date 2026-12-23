-- Lode's database. Postgres runs this file once, when its volume is new (compose.yaml).
-- Don't change it: later changes are the numbered files in updates/, applied by scripts/run.ts.
-- There is one student, with the id below (STUDENT in src/lib/db.ts), so every row carries it.

CREATE TABLE announcements (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid NOT NULL,
    course_id bigint NOT NULL,
    title text NOT NULL,
    body text DEFAULT ''::text NOT NULL,
    url text DEFAULT ''::text NOT NULL,
    posted_at timestamp with time zone NOT NULL,
    source_key text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT announcements_body_check CHECK ((char_length(body) <= 8000)),
    CONSTRAINT announcements_source_key_check CHECK ((char_length(source_key) <= 500)),
    CONSTRAINT announcements_title_check CHECK ((char_length(title) <= 300)),
    CONSTRAINT announcements_url_check CHECK (((url = ''::text) OR (url ~ '^https://'::text)))
);

CREATE TABLE answers_waiting (
    question_id bigint NOT NULL,
    user_id uuid DEFAULT '00000000-0000-4000-8000-000000000001'::uuid NOT NULL,
    answer text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT answers_waiting_answer_check CHECK (((char_length(answer) >= 1) AND (char_length(answer) <= 6000)))
);

CREATE TABLE claude_codes (
    code_hash text NOT NULL,
    user_id uuid NOT NULL,
    client_id text NOT NULL,
    redirect_uri text NOT NULL,
    challenge text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    CONSTRAINT claude_codes_challenge_check CHECK ((char_length(challenge) = 43)),
    CONSTRAINT claude_codes_client_id_check CHECK ((char_length(client_id) <= 100)),
    CONSTRAINT claude_codes_redirect_uri_check CHECK ((char_length(redirect_uri) <= 200))
);

CREATE TABLE claude_connections (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    client_id text NOT NULL,
    access_hash text NOT NULL,
    access_expires timestamp with time zone NOT NULL,
    refresh_hash text NOT NULL,
    previous_hash text,
    rotated_at timestamp with time zone DEFAULT now() NOT NULL,
    refresh_expires timestamp with time zone NOT NULL,
    last_used_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT claude_connections_client_id_check CHECK ((char_length(client_id) <= 100))
);

CREATE TABLE course_files (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid NOT NULL,
    course_id bigint NOT NULL,
    name text NOT NULL,
    folder text DEFAULT ''::text NOT NULL,
    file_path text NOT NULL,
    source_key text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT course_files_folder_check CHECK ((char_length(folder) <= 200)),
    CONSTRAINT course_files_name_check CHECK ((char_length(name) <= 200)),
    CONSTRAINT course_files_own_file CHECK ((file_path ~ (('^'::text || (user_id)::text) || '/[0-9a-f-]{36}/[^/.][^/]*$'::text))),
    CONSTRAINT course_files_source_key_check CHECK ((char_length(source_key) <= 500))
);

CREATE TABLE courses (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid DEFAULT '00000000-0000-4000-8000-000000000001'::uuid NOT NULL,
    code text NOT NULL,
    title text NOT NULL,
    professor text DEFAULT ''::text NOT NULL,
    language text DEFAULT 'English'::text NOT NULL,
    spoken_language text,
    start_date date NOT NULL,
    end_date date,
    color text DEFAULT '#D52B1E'::text NOT NULL,
    cfu numeric(4,1),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    source_key text,
    CONSTRAINT courses_code_check CHECK ((code ~ '^[A-Z0-9-]{1,16}$'::text)),
    CONSTRAINT courses_source_key_check CHECK ((char_length(source_key) <= 200)),
    CONSTRAINT courses_title_check CHECK ((char_length(title) <= 200))
);

CREATE TABLE deadlines (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid DEFAULT '00000000-0000-4000-8000-000000000001'::uuid NOT NULL,
    course_id bigint,
    lecture_id bigint,
    title text NOT NULL,
    date date NOT NULL,
    "time" text DEFAULT ''::text NOT NULL,
    source_text text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'suggested'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    source_key text,
    CONSTRAINT deadlines_source_key_check CHECK ((char_length(source_key) <= 500)),
    CONSTRAINT deadlines_status_check CHECK ((status = ANY (ARRAY['suggested'::text, 'accepted'::text, 'dismissed'::text])))
);

CREATE TABLE documents (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid DEFAULT '00000000-0000-4000-8000-000000000001'::uuid NOT NULL,
    kind text NOT NULL,
    title text NOT NULL,
    brief text DEFAULT ''::text NOT NULL,
    language text DEFAULT 'en'::text NOT NULL,
    course_id bigint,
    research_id bigint,
    sections jsonb DEFAULT '[]'::jsonb NOT NULL,
    sources jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT documents_brief_check CHECK ((char_length(brief) <= 3000)),
    CONSTRAINT documents_kind_check CHECK ((kind = ANY (ARRAY['report'::text, 'presentation'::text]))),
    CONSTRAINT documents_language_check CHECK ((language = ANY (ARRAY['it'::text, 'en'::text]))),
    CONSTRAINT documents_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 300)))
);

CREATE TABLE exam_packs (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid NOT NULL,
    course_id bigint NOT NULL,
    state text DEFAULT 'working'::text NOT NULL,
    error text DEFAULT ''::text NOT NULL,
    papers jsonb DEFAULT '[]'::jsonb NOT NULL,
    topics jsonb DEFAULT '[]'::jsonb NOT NULL,
    mock jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT exam_packs_state_check CHECK ((state = ANY (ARRAY['working'::text, 'ready'::text, 'failed'::text])))
);

CREATE TABLE exams (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid DEFAULT '00000000-0000-4000-8000-000000000001'::uuid NOT NULL,
    course_id bigint,
    title text NOT NULL,
    date date NOT NULL,
    "time" text DEFAULT ''::text NOT NULL,
    kind text DEFAULT 'written'::text NOT NULL,
    room text DEFAULT ''::text NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    registration_opens date,
    registration_closes date,
    enrolled boolean,
    enrolled_checked date,
    CONSTRAINT exams_kind_check CHECK ((kind = ANY (ARRAY['written'::text, 'oral'::text, 'project'::text, 'other'::text])))
);

CREATE TABLE flashcards (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid DEFAULT '00000000-0000-4000-8000-000000000001'::uuid NOT NULL,
    course_id bigint NOT NULL,
    lecture_id bigint,
    front text NOT NULL,
    back text NOT NULL,
    source text DEFAULT 'notes'::text NOT NULL,
    ref text DEFAULT ''::text NOT NULL,
    due timestamp with time zone DEFAULT now() NOT NULL,
    stability double precision DEFAULT 0 NOT NULL,
    difficulty double precision DEFAULT 0 NOT NULL,
    elapsed_days integer DEFAULT 0 NOT NULL,
    scheduled_days integer DEFAULT 0 NOT NULL,
    learning_steps integer DEFAULT 0 NOT NULL,
    reps integer DEFAULT 0 NOT NULL,
    lapses integer DEFAULT 0 NOT NULL,
    state integer DEFAULT 0 NOT NULL,
    last_review timestamp with time zone,
    suspended boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    fsrs jsonb,
    CONSTRAINT flashcards_source_check CHECK ((source = ANY (ARRAY['notes'::text, 'ai'::text, 'user'::text])))
);

CREATE TABLE glossaries (
    lecture_id bigint NOT NULL,
    user_id uuid NOT NULL,
    course_id bigint NOT NULL,
    state text DEFAULT 'working'::text NOT NULL,
    error text DEFAULT ''::text NOT NULL,
    terms jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT glossaries_state_check CHECK ((state = ANY (ARRAY['working'::text, 'ready'::text, 'failed'::text])))
);

CREATE TABLE lectures (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid DEFAULT '00000000-0000-4000-8000-000000000001'::uuid NOT NULL,
    course_id bigint NOT NULL,
    week integer NOT NULL,
    ord integer NOT NULL,
    date date NOT NULL,
    state text NOT NULL,
    progress real,
    message text DEFAULT ''::text NOT NULL,
    slides jsonb DEFAULT '[]'::jsonb NOT NULL,
    notes_md text,
    transcript text,
    errors jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    search tsvector GENERATED ALWAYS AS (to_tsvector('simple'::regconfig, COALESCE(notes_md, ''::text))) STORED,
    title text DEFAULT ''::text NOT NULL,
    notes_original text,
    source text DEFAULT 'recording'::text NOT NULL,
    pages integer,
    writer text DEFAULT 'own'::text NOT NULL,
    written_by text DEFAULT ''::text NOT NULL,
    rewrite boolean DEFAULT false NOT NULL,
    CONSTRAINT lectures_source_check CHECK ((source = ANY (ARRAY['recording'::text, 'slides'::text, 'transcript'::text]))),
    CONSTRAINT lectures_state_check CHECK ((state = ANY (ARRAY['queued'::text, 'downloading'::text, 'transcribing'::text, 'writing'::text, 'waiting_for_notes'::text, 'ready'::text, 'needs_review'::text, 'failed'::text]))),
    CONSTRAINT lectures_writer_check CHECK ((writer = ANY (ARRAY['own'::text]))),
    CONSTRAINT lectures_written_by_check CHECK ((char_length(written_by) <= 80))
);

CREATE TABLE libretto (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid DEFAULT '00000000-0000-4000-8000-000000000001'::uuid NOT NULL,
    course_id bigint,
    name text NOT NULL,
    cfu numeric(4,1) NOT NULL,
    grade integer,
    lode boolean DEFAULT false NOT NULL,
    passed_on date,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT libretto_cfu_check CHECK (((cfu > (0)::numeric) AND (cfu <= (60)::numeric))),
    CONSTRAINT libretto_check CHECK (((NOT lode) OR (grade = 30))),
    CONSTRAINT libretto_grade_check CHECK (((grade >= 18) AND (grade <= 30)))
);

CREATE TABLE oral_sessions (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid DEFAULT '00000000-0000-4000-8000-000000000001'::uuid NOT NULL,
    course_id bigint NOT NULL,
    lecture_id bigint,
    language text DEFAULT 'it'::text NOT NULL,
    questions jsonb NOT NULL,
    answers jsonb DEFAULT '[]'::jsonb NOT NULL,
    state text DEFAULT 'asking'::text NOT NULL,
    current integer DEFAULT 0 NOT NULL,
    followup_q text,
    average numeric(5,2),
    grade integer,
    lode boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    finished_at timestamp with time zone,
    CONSTRAINT oral_sessions_grade_check CHECK (((grade >= 18) AND (grade <= 30))),
    CONSTRAINT oral_sessions_language_check CHECK ((language = ANY (ARRAY['it'::text, 'en'::text]))),
    CONSTRAINT oral_sessions_state_check CHECK ((state = ANY (ARRAY['asking'::text, 'followup'::text, 'done'::text])))
);

CREATE TABLE past_papers (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid DEFAULT '00000000-0000-4000-8000-000000000001'::uuid NOT NULL,
    course_id bigint NOT NULL,
    name text NOT NULL,
    file_path text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    source_key text,
    CONSTRAINT past_papers_own_file CHECK ((file_path ~ (('^'::text || (user_id)::text) || '/[0-9a-f-]{36}/[^/.][^/]*$'::text))),
    CONSTRAINT past_papers_source_key_check CHECK ((char_length(source_key) <= 500))
);

CREATE TABLE pdf_files (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid NOT NULL,
    course_id bigint NOT NULL,
    file_path text NOT NULL,
    name text NOT NULL,
    kind text NOT NULL,
    pages integer DEFAULT 0 NOT NULL,
    has_text boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    ai_pages integer DEFAULT 0 NOT NULL,
    ai_started timestamp with time zone,
    ai_error text DEFAULT ''::text NOT NULL,
    CONSTRAINT pdf_files_kind_check CHECK ((kind = ANY (ARRAY['slides'::text, 'paper'::text]))),
    CONSTRAINT pdf_files_name_check CHECK ((char_length(name) <= 200))
);

CREATE TABLE pdf_pages (
    file_id bigint NOT NULL,
    user_id uuid NOT NULL,
    course_id bigint NOT NULL,
    page integer NOT NULL,
    text text NOT NULL,
    search tsvector GENERATED ALWAYS AS (to_tsvector('simple'::regconfig, text)) STORED,
    CONSTRAINT pdf_pages_text_check CHECK ((char_length(text) <= 20000))
);

CREATE TABLE profiles (
    id uuid NOT NULL,
    locale text DEFAULT 'en'::text NOT NULL,
    daily_minutes integer DEFAULT 120 NOT NULL,
    study_days text DEFAULT '1,2,3,4,5,6'::text NOT NULL,
    calendar_token text DEFAULT replace(((gen_random_uuid())::text || (gen_random_uuid())::text), '-'::text, ''::text) NOT NULL,
    extension_token_hash text,
    graduation_scale integer DEFAULT 110 NOT NULL,
    CONSTRAINT profiles_daily_minutes_check CHECK (((daily_minutes >= 15) AND (daily_minutes <= 720))),
    CONSTRAINT profiles_locale_check CHECK ((locale = ANY (ARRAY['it'::text, 'en'::text]))),
    CONSTRAINT profiles_study_days CHECK ((study_days ~ '^[1-7](,[1-7]){0,6}$'::text))
);

CREATE TABLE question_attempts (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid DEFAULT '00000000-0000-4000-8000-000000000001'::uuid NOT NULL,
    question_id bigint NOT NULL,
    answer text NOT NULL,
    score integer NOT NULL,
    grade integer,
    feedback text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    steps jsonb DEFAULT '[]'::jsonb NOT NULL,
    from_photo boolean DEFAULT false NOT NULL,
    CONSTRAINT question_attempts_score_check CHECK (((score >= 0) AND (score <= 100)))
);

CREATE TABLE questions (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid DEFAULT '00000000-0000-4000-8000-000000000001'::uuid NOT NULL,
    course_id bigint NOT NULL,
    lecture_id bigint,
    kind text DEFAULT 'open'::text NOT NULL,
    prompt text NOT NULL,
    options jsonb,
    answer text NOT NULL,
    ref text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    exam_pack_id bigint,
    CONSTRAINT questions_kind_check CHECK ((kind = ANY (ARRAY['open'::text, 'mcq'::text])))
);

CREATE TABLE research_briefs (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid DEFAULT '00000000-0000-4000-8000-000000000001'::uuid NOT NULL,
    course_id bigint,
    question text NOT NULL,
    kind text DEFAULT 'report'::text NOT NULL,
    sources jsonb DEFAULT '[]'::jsonb NOT NULL,
    brief jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT research_briefs_kind_check CHECK ((kind = ANY (ARRAY['report'::text, 'thesis'::text, 'paper'::text, 'presentation'::text]))),
    CONSTRAINT research_briefs_question_check CHECK ((char_length(question) <= 1500))
);

CREATE TABLE slots (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid DEFAULT '00000000-0000-4000-8000-000000000001'::uuid NOT NULL,
    course_id bigint NOT NULL,
    weekday integer NOT NULL,
    start text NOT NULL,
    "end" text NOT NULL,
    room text DEFAULT ''::text NOT NULL,
    CONSTRAINT slots_check CHECK (("end" > start)),
    CONSTRAINT slots_end_check CHECK (("end" ~ '^\d\d:\d\d$'::text)),
    CONSTRAINT slots_start_check CHECK ((start ~ '^\d\d:\d\d$'::text)),
    CONSTRAINT slots_weekday_check CHECK (((weekday >= 1) AND (weekday <= 7)))
);

CREATE TABLE study_sessions (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid DEFAULT '00000000-0000-4000-8000-000000000001'::uuid NOT NULL,
    course_id bigint NOT NULL,
    minutes integer NOT NULL,
    steps jsonb NOT NULL,
    current integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    finished_at timestamp with time zone,
    CONSTRAINT study_sessions_minutes_check CHECK (((minutes >= 5) AND (minutes <= 120)))
);

CREATE TABLE study_tasks (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid DEFAULT '00000000-0000-4000-8000-000000000001'::uuid NOT NULL,
    date date NOT NULL,
    course_id bigint,
    exam_id bigint,
    lecture_id bigint,
    kind text NOT NULL,
    title text NOT NULL,
    minutes integer NOT NULL,
    done boolean DEFAULT false NOT NULL
);

CREATE TABLE transcript_links (
    token_hash text NOT NULL,
    user_id uuid NOT NULL,
    course_id bigint NOT NULL,
    date date NOT NULL,
    slides jsonb DEFAULT '[]'::jsonb NOT NULL,
    another boolean DEFAULT false NOT NULL,
    expires_at timestamp with time zone NOT NULL
);

CREATE TABLE writing_reviews (
    id bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid DEFAULT '00000000-0000-4000-8000-000000000001'::uuid NOT NULL,
    brief_id bigint,
    title text DEFAULT ''::text NOT NULL,
    draft text NOT NULL,
    review jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT writing_reviews_draft_check CHECK ((char_length(draft) <= 40000)),
    CONSTRAINT writing_reviews_title_check CHECK ((char_length(title) <= 200))
);

ALTER TABLE announcements ADD CONSTRAINT announcements_course_id_source_key_key UNIQUE (course_id, source_key);
ALTER TABLE announcements ADD CONSTRAINT announcements_pkey PRIMARY KEY (id);
ALTER TABLE answers_waiting ADD CONSTRAINT answers_waiting_pkey PRIMARY KEY (question_id);
ALTER TABLE claude_codes ADD CONSTRAINT claude_codes_pkey PRIMARY KEY (code_hash);
ALTER TABLE claude_connections ADD CONSTRAINT claude_connections_access_hash_key UNIQUE (access_hash);
ALTER TABLE claude_connections ADD CONSTRAINT claude_connections_pkey PRIMARY KEY (id);
ALTER TABLE claude_connections ADD CONSTRAINT claude_connections_previous_hash_key UNIQUE (previous_hash);
ALTER TABLE claude_connections ADD CONSTRAINT claude_connections_refresh_hash_key UNIQUE (refresh_hash);
ALTER TABLE course_files ADD CONSTRAINT course_files_course_id_source_key_key UNIQUE (course_id, source_key);
ALTER TABLE course_files ADD CONSTRAINT course_files_pkey PRIMARY KEY (id);
ALTER TABLE courses ADD CONSTRAINT courses_pkey PRIMARY KEY (id);
ALTER TABLE courses ADD CONSTRAINT courses_user_id_code_key UNIQUE (user_id, code);
ALTER TABLE deadlines ADD CONSTRAINT deadlines_pkey PRIMARY KEY (id);
ALTER TABLE deadlines ADD CONSTRAINT deadlines_source UNIQUE (course_id, source_key);
ALTER TABLE deadlines ADD CONSTRAINT deadlines_user_id_lecture_id_date_title_key UNIQUE (user_id, lecture_id, date, title);
ALTER TABLE documents ADD CONSTRAINT documents_pkey PRIMARY KEY (id);
ALTER TABLE exam_packs ADD CONSTRAINT exam_packs_pkey PRIMARY KEY (id);
ALTER TABLE exams ADD CONSTRAINT exams_pkey PRIMARY KEY (id);
ALTER TABLE flashcards ADD CONSTRAINT flashcards_lecture_id_front_key UNIQUE (lecture_id, front);
ALTER TABLE flashcards ADD CONSTRAINT flashcards_pkey PRIMARY KEY (id);
ALTER TABLE glossaries ADD CONSTRAINT glossaries_pkey PRIMARY KEY (lecture_id);
ALTER TABLE lectures ADD CONSTRAINT lectures_course_id_week_ord_key UNIQUE (course_id, week, ord);
ALTER TABLE lectures ADD CONSTRAINT lectures_pkey PRIMARY KEY (id);
ALTER TABLE libretto ADD CONSTRAINT libretto_pkey PRIMARY KEY (id);
ALTER TABLE oral_sessions ADD CONSTRAINT oral_sessions_pkey PRIMARY KEY (id);
ALTER TABLE past_papers ADD CONSTRAINT past_papers_pkey PRIMARY KEY (id);
ALTER TABLE past_papers ADD CONSTRAINT past_papers_source UNIQUE (course_id, source_key);
ALTER TABLE pdf_files ADD CONSTRAINT pdf_files_course_id_file_path_key UNIQUE (course_id, file_path);
ALTER TABLE pdf_files ADD CONSTRAINT pdf_files_pkey PRIMARY KEY (id);
ALTER TABLE pdf_pages ADD CONSTRAINT pdf_pages_pkey PRIMARY KEY (file_id, page);
ALTER TABLE profiles ADD CONSTRAINT profiles_calendar_token_key UNIQUE (calendar_token);
ALTER TABLE profiles ADD CONSTRAINT profiles_extension_token_hash_key UNIQUE (extension_token_hash);
ALTER TABLE profiles ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);
ALTER TABLE question_attempts ADD CONSTRAINT question_attempts_pkey PRIMARY KEY (id);
ALTER TABLE questions ADD CONSTRAINT questions_pkey PRIMARY KEY (id);
ALTER TABLE research_briefs ADD CONSTRAINT research_briefs_pkey PRIMARY KEY (id);
ALTER TABLE slots ADD CONSTRAINT slots_pkey PRIMARY KEY (id);
ALTER TABLE study_sessions ADD CONSTRAINT study_sessions_pkey PRIMARY KEY (id);
ALTER TABLE study_tasks ADD CONSTRAINT study_tasks_exam_id_lecture_id_kind_key UNIQUE (exam_id, lecture_id, kind);
ALTER TABLE study_tasks ADD CONSTRAINT study_tasks_pkey PRIMARY KEY (id);
ALTER TABLE transcript_links ADD CONSTRAINT transcript_links_pkey PRIMARY KEY (token_hash);
ALTER TABLE writing_reviews ADD CONSTRAINT writing_reviews_pkey PRIMARY KEY (id);

CREATE INDEX answers_waiting_user ON answers_waiting (user_id);
CREATE INDEX claude_connections_user ON claude_connections (user_id);
CREATE UNIQUE INDEX courses_source ON courses (user_id, source_key) WHERE (source_key IS NOT NULL);
CREATE INDEX documents_user ON documents (user_id, updated_at DESC);
CREATE INDEX exam_packs_course ON exam_packs (course_id, created_at DESC);
CREATE UNIQUE INDEX exam_packs_one_working ON exam_packs (course_id) WHERE (state = 'working'::text);
CREATE INDEX flashcards_due ON flashcards (user_id, due) WHERE (NOT suspended);
CREATE INDEX glossaries_course ON glossaries (course_id);
CREATE INDEX lectures_search ON lectures USING gin (search);
CREATE INDEX oral_sessions_course ON oral_sessions (course_id, created_at DESC);
CREATE INDEX pdf_pages_course ON pdf_pages (course_id);
CREATE INDEX pdf_pages_search ON pdf_pages USING gin (search);
CREATE INDEX research_briefs_user ON research_briefs (user_id, created_at DESC);
CREATE INDEX study_sessions_user ON study_sessions (user_id, created_at DESC);
CREATE INDEX study_tasks_user_date ON study_tasks (user_id, date);
CREATE INDEX transcript_links_course ON transcript_links (course_id);
CREATE INDEX transcript_links_user ON transcript_links (user_id);

ALTER TABLE announcements ADD CONSTRAINT announcements_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE;
ALTER TABLE announcements ADD CONSTRAINT announcements_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE answers_waiting ADD CONSTRAINT answers_waiting_question_id_fkey FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE;
ALTER TABLE answers_waiting ADD CONSTRAINT answers_waiting_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE claude_codes ADD CONSTRAINT claude_codes_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE claude_connections ADD CONSTRAINT claude_connections_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE course_files ADD CONSTRAINT course_files_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE;
ALTER TABLE course_files ADD CONSTRAINT course_files_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE courses ADD CONSTRAINT courses_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE deadlines ADD CONSTRAINT deadlines_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE;
ALTER TABLE deadlines ADD CONSTRAINT deadlines_lecture_id_fkey FOREIGN KEY (lecture_id) REFERENCES lectures(id) ON DELETE CASCADE;
ALTER TABLE deadlines ADD CONSTRAINT deadlines_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE documents ADD CONSTRAINT documents_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL;
ALTER TABLE documents ADD CONSTRAINT documents_research_id_fkey FOREIGN KEY (research_id) REFERENCES research_briefs(id) ON DELETE SET NULL;
ALTER TABLE documents ADD CONSTRAINT documents_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE exam_packs ADD CONSTRAINT exam_packs_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE;
ALTER TABLE exam_packs ADD CONSTRAINT exam_packs_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE exams ADD CONSTRAINT exams_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE;
ALTER TABLE exams ADD CONSTRAINT exams_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE flashcards ADD CONSTRAINT flashcards_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE;
ALTER TABLE flashcards ADD CONSTRAINT flashcards_lecture_id_fkey FOREIGN KEY (lecture_id) REFERENCES lectures(id) ON DELETE CASCADE;
ALTER TABLE flashcards ADD CONSTRAINT flashcards_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE glossaries ADD CONSTRAINT glossaries_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE;
ALTER TABLE glossaries ADD CONSTRAINT glossaries_lecture_id_fkey FOREIGN KEY (lecture_id) REFERENCES lectures(id) ON DELETE CASCADE;
ALTER TABLE glossaries ADD CONSTRAINT glossaries_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE lectures ADD CONSTRAINT lectures_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE;
ALTER TABLE lectures ADD CONSTRAINT lectures_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE libretto ADD CONSTRAINT libretto_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL;
ALTER TABLE libretto ADD CONSTRAINT libretto_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE oral_sessions ADD CONSTRAINT oral_sessions_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE;
ALTER TABLE oral_sessions ADD CONSTRAINT oral_sessions_lecture_id_fkey FOREIGN KEY (lecture_id) REFERENCES lectures(id) ON DELETE SET NULL;
ALTER TABLE oral_sessions ADD CONSTRAINT oral_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE past_papers ADD CONSTRAINT past_papers_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE;
ALTER TABLE past_papers ADD CONSTRAINT past_papers_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE pdf_files ADD CONSTRAINT pdf_files_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE;
ALTER TABLE pdf_files ADD CONSTRAINT pdf_files_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE pdf_pages ADD CONSTRAINT pdf_pages_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE;
ALTER TABLE pdf_pages ADD CONSTRAINT pdf_pages_file_id_fkey FOREIGN KEY (file_id) REFERENCES pdf_files(id) ON DELETE CASCADE;
ALTER TABLE pdf_pages ADD CONSTRAINT pdf_pages_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE question_attempts ADD CONSTRAINT question_attempts_question_id_fkey FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE;
ALTER TABLE question_attempts ADD CONSTRAINT question_attempts_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE questions ADD CONSTRAINT questions_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE;
ALTER TABLE questions ADD CONSTRAINT questions_exam_pack_id_fkey FOREIGN KEY (exam_pack_id) REFERENCES exam_packs(id) ON DELETE CASCADE;
ALTER TABLE questions ADD CONSTRAINT questions_lecture_id_fkey FOREIGN KEY (lecture_id) REFERENCES lectures(id) ON DELETE CASCADE;
ALTER TABLE questions ADD CONSTRAINT questions_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE research_briefs ADD CONSTRAINT research_briefs_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL;
ALTER TABLE research_briefs ADD CONSTRAINT research_briefs_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE slots ADD CONSTRAINT slots_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE;
ALTER TABLE slots ADD CONSTRAINT slots_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE study_sessions ADD CONSTRAINT study_sessions_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE;
ALTER TABLE study_sessions ADD CONSTRAINT study_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE study_tasks ADD CONSTRAINT study_tasks_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE;
ALTER TABLE study_tasks ADD CONSTRAINT study_tasks_exam_id_fkey FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE;
ALTER TABLE study_tasks ADD CONSTRAINT study_tasks_lecture_id_fkey FOREIGN KEY (lecture_id) REFERENCES lectures(id) ON DELETE CASCADE;
ALTER TABLE study_tasks ADD CONSTRAINT study_tasks_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE transcript_links ADD CONSTRAINT transcript_links_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE;
ALTER TABLE transcript_links ADD CONSTRAINT transcript_links_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE writing_reviews ADD CONSTRAINT writing_reviews_brief_id_fkey FOREIGN KEY (brief_id) REFERENCES research_briefs(id) ON DELETE SET NULL;
ALTER TABLE writing_reviews ADD CONSTRAINT writing_reviews_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

CREATE FUNCTION rotate_claude_token(p_old text, p_client text, p_access text, p_refresh text, p_access_expires timestamp with time zone, p_refresh_expires timestamp with time zone) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare c claude_connections;
begin
  select * into c from claude_connections where refresh_hash = p_old or previous_hash = p_old for update;
  if not found or c.client_id <> p_client then return false; end if;
  if c.refresh_expires < now() or (c.refresh_hash <> p_old and c.rotated_at < now() - interval '1 minute') then
    delete from claude_connections where id = c.id;
    return false;
  end if;
  update claude_connections
  set access_hash = p_access, access_expires = p_access_expires, refresh_hash = p_refresh, refresh_expires = p_refresh_expires,
      previous_hash = p_old, rotated_at = now(), last_used_at = now()
  where id = c.id;
  return true;
end $$;

CREATE FUNCTION search_notes(p_query text, p_course bigint DEFAULT NULL::bigint) RETURNS TABLE(lecture_id bigint, course_id bigint, week integer, ord integer, date date, rank real, snippet text)
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    AS $$
  with q as (select websearch_to_tsquery('simple', p_query) as tsq)
  select l.id, l.course_id, l.week, l.ord, l.date,
         ts_rank_cd(l.search, q.tsq) as rank,
         ts_headline('simple', l.notes_md, q.tsq,
           'StartSel=<<, StopSel=>>, MaxWords=28, MinWords=12, MaxFragments=2, FragmentDelimiter= … ')
  from lectures l, q
  where l.state = 'ready' and l.search @@ q.tsq and (p_course is null or l.course_id = p_course)
  order by rank desc, l.date desc
  limit 40;
$$;

CREATE FUNCTION search_pdf_pages(p_query text, p_course bigint, p_limit integer DEFAULT 12) RETURNS TABLE(file_id bigint, name text, kind text, page integer, text text, rank real)
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    AS $$
  with q as (select websearch_to_tsquery('simple', p_query) as tsq)
  select p.file_id, f.name, f.kind, p.page, p.text, ts_rank_cd(p.search, q.tsq, 1) as rank
  from pdf_pages p join pdf_files f on f.id = p.file_id, q
  where p.course_id = p_course and p.search @@ q.tsq
  order by rank desc, p.file_id, p.page limit least(p_limit, 50);
$$;

CREATE FUNCTION unread_pdfs(p_limit integer) RETURNS TABLE(user_id uuid, course_id bigint, file_path text, name text, kind text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select u.user_id, u.course_id, u.file_path, left(u.name, 200), u.kind from (
    select distinct on (x.course_id, x.file_path) x.* from (
      select p.user_id, p.course_id, p.file_path, p.name, 'paper' as kind, p.created_at from past_papers p
      union all
      select f.user_id, f.course_id, f.file_path, f.name, 'slides', f.created_at from course_files f
      union all
      select l.user_id, l.course_id, s.path, regexp_replace(s.path, '^.*/', ''), 'slides', l.created_at
        from lectures l, jsonb_array_elements_text(l.slides) as s(path)
    ) x order by x.course_id, x.file_path, x.kind, x.created_at
  ) u
  where not exists (select 1 from pdf_files d where d.course_id = u.course_id and d.file_path = u.file_path)
  order by u.created_at limit p_limit;
$$;

INSERT INTO profiles (id) VALUES ('00000000-0000-4000-8000-000000000001');

-- What the app may do, through PostgREST. It can't change the schema.
CREATE ROLE lode NOLOGIN;
GRANT USAGE ON SCHEMA public TO lode;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO lode;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO lode;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO lode;
