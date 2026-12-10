-- =============================================================================
-- ATIVA — Plataforma Pedagógica ZDP (Lev Vygotsky) & ODS 4
-- Fundação SQL de Produção para PostgreSQL / Supabase
-- =============================================================================
-- Recursos incluídos:
--   1. 14 tabelas normalizadas com integridade referencial rigorosa
--   2. Índices B-Tree e GIN otimizados para school_id, class_id e competências
--   3. Preservação explícita das 6 colisões semânticas de competências
--      (H01/H1, H02/H2, H06/H6, H07/H7, MA07/MA7, D01/D1)
--   4. Row-Level Security (RLS) multi-tenant em todas as tabelas:
--      - Isolamento estrito por school_id
--      - Acesso global restrito exclusivamente ao perfil ADMIN
--      - Bloqueio total de escrita no banco para is_external_guest = true
--      - Proteção reforçada de dados de menores (LGPD Art. 14) em students
--        e assessment_results
--      - Trilha imutável (append-only) em audit_logs
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =============================================================================
-- 1. FUNÇÃO UTILITÁRIA DE ATUALIZAÇÃO DE TIMESTAMPS
-- =============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- =============================================================================
-- 2. TABELAS NORMALIZADAS (14 TABELAS)
-- =============================================================================

-- 2.1 Escolas / Organizações (Tenants)
CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_key TEXT UNIQUE,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'Escola Pública'
    CHECK (type IN ('Escola Pública', 'Escola Privada', 'ONG', 'Rede Municipal', 'Outro')),
  city TEXT NOT NULL DEFAULT '',
  state CHAR(2) NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_organizations_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.2 Perfis de Usuários (integrado ao auth.users do Supabase)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'PROFESSOR'
    CHECK (role IN ('ADMIN', 'DIRETOR', 'COORDENADOR', 'PROFESSOR', 'ALUNO')),
  is_external_guest BOOLEAN NOT NULL DEFAULT FALSE,
  student_id UUID,
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_guest_not_admin CHECK (NOT (is_external_guest AND role = 'ADMIN'))
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.3 Turmas
CREATE TABLE IF NOT EXISTS public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  teacher_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  grade_level TEXT NOT NULL DEFAULT '',
  academic_year SMALLINT NOT NULL DEFAULT EXTRACT(YEAR FROM NOW())::SMALLINT,
  schedule TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_classes_updated_at
  BEFORE UPDATE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.4 Vínculo Equipe Docente ↔ Turmas (suporte a múltiplos professores/coordenadores por turma)
CREATE TABLE IF NOT EXISTS public.class_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  member_role TEXT NOT NULL DEFAULT 'PROFESSOR'
    CHECK (member_role IN ('PROFESSOR', 'PROFESSOR_AUXILIAR', 'COORDENADOR')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (class_id, profile_id)
);

-- 2.5 Estudantes (Dados sensíveis de menores — LGPD Art. 14)
CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  age SMALLINT CHECK (age IS NULL OR (age >= 4 AND age <= 25)),
  grade_level TEXT NOT NULL DEFAULT '',
  current_level TEXT NOT NULL DEFAULT 'Desbravador'
    CHECK (current_level IN (
      'Desbravador',
      'Mochileiro',
      'Navegador',
      'Mergulhador',
      'Alpinista',
      'Aviador',
      'Astronauta'
    )),
  -- Códigos canônicos normalizados preservando as 6 colisões semânticas (ex.: H01 vs H1)
  mastered_skills TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  last_assessment_score NUMERIC(5,2) CHECK (last_assessment_score IS NULL OR (last_assessment_score >= 0 AND last_assessment_score <= 100)),
  avatar_url TEXT,
  pedagogical_notes TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_students_updated_at
  BEFORE UPDATE ON public.students
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Vincula opcionalmente profiles.student_id -> students.id para contas de ALUNO
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'fk_profiles_student_id'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT fk_profiles_student_id
      FOREIGN KEY (student_id) REFERENCES public.students(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 2.6 Catálogo Canônico de Competências (preserva case/zero-padding das 6 colisões protegidas)
CREATE TABLE IF NOT EXISTS public.competencies (
  code TEXT PRIMARY KEY,
  track TEXT NOT NULL
    CHECK (track IN (
      'Leitura',
      'Matemática',
      'Redação',
      'Inglês',
      'Descoberta',
      'Habilidades para a Vida',
      'Linguagens'
    )),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  recommended_level TEXT NOT NULL DEFAULT 'Desbravador'
    CHECK (recommended_level IN (
      'Desbravador',
      'Mochileiro',
      'Navegador',
      'Mergulhador',
      'Alpinista',
      'Aviador',
      'Astronauta'
    )),
  order_index INTEGER NOT NULL DEFAULT 0,
  has_semantic_collision BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_competencies_updated_at
  BEFORE UPDATE ON public.competencies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.7 Banco Saneado de Atividades (school_id NULL = catálogo nacional ATIVA; preenchido = atividade autoral da escola)
CREATE TABLE IF NOT EXISTS public.activities (
  id TEXT PRIMARY KEY,
  school_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  track TEXT NOT NULL
    CHECK (track IN (
      'Leitura',
      'Matemática',
      'Redação',
      'Inglês',
      'Descoberta',
      'Habilidades para a Vida',
      'Linguagens'
    )),
  recommended_level TEXT NOT NULL DEFAULT 'Desbravador'
    CHECK (recommended_level IN (
      'Desbravador',
      'Mochileiro',
      'Navegador',
      'Mergulhador',
      'Alpinista',
      'Aviador',
      'Astronauta'
    )),
  group_size TEXT NOT NULL DEFAULT 'DUPLA'
    CHECK (group_size IN ('INDIVIDUAL', 'DUPLA', 'PEQUENOS_GRUPOS', 'TURMA')),
  duration_minutes SMALLINT NOT NULL DEFAULT 35 CHECK (duration_minutes > 0 AND duration_minutes <= 90),
  moment_allocated SMALLINT NOT NULL DEFAULT 3 CHECK (moment_allocated BETWEEN 1 AND 4),
  requires_printable_sheet BOOLEAN NOT NULL DEFAULT FALSE,
  objectives TEXT NOT NULL DEFAULT '',
  materials TEXT NOT NULL DEFAULT '',
  scaffolding TEXT NOT NULL DEFAULT '',
  challenge TEXT NOT NULL DEFAULT '',
  mascot TEXT NOT NULL DEFAULT 'Guima',
  external_link TEXT DEFAULT '',
  created_by_ai BOOLEAN NOT NULL DEFAULT FALSE,
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_activities_updated_at
  BEFORE UPDATE ON public.activities
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.8 Relação N:N entre Atividades e Competências
CREATE TABLE IF NOT EXISTS public.activity_competencies (
  activity_id TEXT NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
  competency_code TEXT NOT NULL REFERENCES public.competencies(code) ON DELETE RESTRICT,
  pedagogical_role TEXT NOT NULL DEFAULT 'focal'
    CHECK (pedagogical_role IN ('focal', 'apoio', 'desafio')),
  PRIMARY KEY (activity_id, competency_code)
);

-- 2.9 Banco de Rotinas de Acolhimento (Momento 1 — preserva os 5 blocos estruturais)
CREATE TABLE IF NOT EXISTS public.welcome_routines (
  id TEXT PRIMARY KEY,
  school_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  door_reception TEXT NOT NULL DEFAULT '',
  prior_preparation TEXT NOT NULL DEFAULT '',
  creative_roll_call TEXT NOT NULL DEFAULT '',
  mindfulness_script TEXT NOT NULL DEFAULT '',
  duration_minutes SMALLINT NOT NULL DEFAULT 10 CHECK (duration_minutes > 0 AND duration_minutes <= 30),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_welcome_routines_updated_at
  BEFORE UPDATE ON public.welcome_routines
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.10 Avaliações Diagnósticas MAPA
CREATE TABLE IF NOT EXISTS public.assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  track TEXT NOT NULL
    CHECK (track IN (
      'Leitura',
      'Matemática',
      'Redação',
      'Inglês',
      'Descoberta',
      'Habilidades para a Vida',
      'Linguagens'
    )),
  target_type TEXT NOT NULL DEFAULT 'class'
    CHECK (target_type IN ('class', 'student', 'group')),
  target_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  skill_codes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  scheduled_date DATE,
  status TEXT NOT NULL DEFAULT 'Agendado'
    CHECK (status IN ('Agendado', 'Em Andamento', 'Concluído', 'Cancelado')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_assessments_updated_at
  BEFORE UPDATE ON public.assessments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.11 Resultados Individuais de Avaliações MAPA (Dados sensíveis de menores — LGPD Art. 14)
CREATE TABLE IF NOT EXISTS public.assessment_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  assessment_id UUID NOT NULL REFERENCES public.assessments(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  score NUMERIC(5,2) NOT NULL CHECK (score >= 0 AND score <= 100),
  mastered_skills TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  teacher_notes TEXT NOT NULL DEFAULT '',
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.12 Planos de Aula (4 Momentos — teto rigoroso de 90 minutos)
CREATE TABLE IF NOT EXISTS public.lesson_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  teacher_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  lesson_date DATE NOT NULL DEFAULT CURRENT_DATE,
  week_range TEXT NOT NULL DEFAULT '',
  primary_track TEXT NOT NULL DEFAULT 'Leitura'
    CHECK (primary_track IN (
      'Leitura',
      'Matemática',
      'Redação',
      'Inglês',
      'Descoberta',
      'Habilidades para a Vida',
      'Linguagens'
    )),
  target_student_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  target_skills TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  total_duration_minutes SMALLINT NOT NULL
    CHECK (total_duration_minutes > 0 AND total_duration_minutes <= 90),
  moments JSONB NOT NULL DEFAULT '{}'::JSONB,
  general_notes TEXT NOT NULL DEFAULT '',
  google_sheets_url TEXT,
  google_sheets_synced BOOLEAN NOT NULL DEFAULT FALSE,
  last_checkin_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_lesson_plans_updated_at
  BEFORE UPDATE ON public.lesson_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.13 Check-ins Formativos de Aula (Modo Sala de Aula)
CREATE TABLE IF NOT EXISTS public.lesson_plan_checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  lesson_plan_id UUID NOT NULL REFERENCES public.lesson_plans(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  teacher_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  present_student_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  -- Mapa { "<student_id>": ["L1", "L2"] } contendo competências normalizadas consolidadas na aula
  mastered_by_student JSONB NOT NULL DEFAULT '{}'::JSONB,
  teacher_observation TEXT NOT NULL DEFAULT '',
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.14 Logs de Auditoria Imutáveis (Conformidade LGPD Art. 14)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  actor_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL,
  actor_email TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  ip_address INET,
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 3. ÍNDICES DE PERFORMANCE (school_id, class_id, competências e auditoria)
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_profiles_school_id ON public.profiles(school_id);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_student_id ON public.profiles(student_id) WHERE student_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_classes_school_id ON public.classes(school_id);
CREATE INDEX IF NOT EXISTS idx_classes_teacher_id ON public.classes(teacher_id);

CREATE INDEX IF NOT EXISTS idx_class_members_school_id ON public.class_members(school_id);
CREATE INDEX IF NOT EXISTS idx_class_members_class_id ON public.class_members(class_id);
CREATE INDEX IF NOT EXISTS idx_class_members_profile_id ON public.class_members(profile_id);

CREATE INDEX IF NOT EXISTS idx_students_school_id ON public.students(school_id);
CREATE INDEX IF NOT EXISTS idx_students_class_id ON public.students(class_id);
CREATE INDEX IF NOT EXISTS idx_students_school_class ON public.students(school_id, class_id);
CREATE INDEX IF NOT EXISTS idx_students_mastered_skills_gin ON public.students USING GIN (mastered_skills);

CREATE INDEX IF NOT EXISTS idx_competencies_track_order ON public.competencies(track, order_index);

CREATE INDEX IF NOT EXISTS idx_activities_school_id ON public.activities(school_id);
CREATE INDEX IF NOT EXISTS idx_activities_track_level ON public.activities(track, recommended_level);
CREATE INDEX IF NOT EXISTS idx_activities_printable ON public.activities(requires_printable_sheet) WHERE requires_printable_sheet = TRUE;

CREATE INDEX IF NOT EXISTS idx_activity_competencies_code ON public.activity_competencies(competency_code);
CREATE INDEX IF NOT EXISTS idx_activity_competencies_activity ON public.activity_competencies(activity_id);

CREATE INDEX IF NOT EXISTS idx_welcome_routines_school_id ON public.welcome_routines(school_id);

CREATE INDEX IF NOT EXISTS idx_assessments_school_id ON public.assessments(school_id);
CREATE INDEX IF NOT EXISTS idx_assessments_class_id ON public.assessments(class_id);
CREATE INDEX IF NOT EXISTS idx_assessments_skill_codes_gin ON public.assessments USING GIN (skill_codes);

CREATE INDEX IF NOT EXISTS idx_assessment_results_school_id ON public.assessment_results(school_id);
CREATE INDEX IF NOT EXISTS idx_assessment_results_class_id ON public.assessment_results(class_id);
CREATE INDEX IF NOT EXISTS idx_assessment_results_student_id ON public.assessment_results(student_id);
CREATE INDEX IF NOT EXISTS idx_assessment_results_assessment_id ON public.assessment_results(assessment_id);
CREATE INDEX IF NOT EXISTS idx_assessment_results_skills_gin ON public.assessment_results USING GIN (mastered_skills);

CREATE INDEX IF NOT EXISTS idx_lesson_plans_school_id ON public.lesson_plans(school_id);
CREATE INDEX IF NOT EXISTS idx_lesson_plans_class_id ON public.lesson_plans(class_id);
CREATE INDEX IF NOT EXISTS idx_lesson_plans_date ON public.lesson_plans(school_id, lesson_date DESC);
CREATE INDEX IF NOT EXISTS idx_lesson_plans_target_skills_gin ON public.lesson_plans USING GIN (target_skills);

CREATE INDEX IF NOT EXISTS idx_lesson_plan_checkins_school_id ON public.lesson_plan_checkins(school_id);
CREATE INDEX IF NOT EXISTS idx_lesson_plan_checkins_plan_id ON public.lesson_plan_checkins(lesson_plan_id);
CREATE INDEX IF NOT EXISTS idx_lesson_plan_checkins_class_id ON public.lesson_plan_checkins(class_id);
CREATE INDEX IF NOT EXISTS idx_lesson_plan_checkins_completed_at ON public.lesson_plan_checkins(completed_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_school_created ON public.audit_logs(school_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs(action, created_at DESC);

-- =============================================================================
-- 4. FUNÇÕES AUXILIARES DE CONTEXTO DE SEGURANÇA (RLS HELPERS)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.role
  FROM public.profiles p
  WHERE p.id = auth.uid() AND p.is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_school_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.school_id
  FROM public.profiles p
  WHERE p.id = auth.uid() AND p.is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_student_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.student_id
  FROM public.profiles p
  WHERE p.id = auth.uid() AND p.is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_global_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_active = TRUE
      AND p.role = 'ADMIN'
      AND p.is_external_guest = FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_external_guest()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT p.is_external_guest
      FROM public.profiles p
      WHERE p.id = auth.uid()
      LIMIT 1
    ),
    TRUE
  );
$$;

-- Verifica se o usuário pode gravar em uma escola (bloqueia is_external_guest = true e ALUNO no banco)
CREATE OR REPLACE FUNCTION public.can_write_in_school(target_school_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_active = TRUE
      AND p.is_external_guest = FALSE
      AND p.role IN ('ADMIN', 'DIRETOR', 'COORDENADOR', 'PROFESSOR')
      AND (p.role = 'ADMIN' OR p.school_id = target_school_id)
  );
$$;

-- Verifica se o usuário pertence à equipe autorizada de uma turma específica
CREATE OR REPLACE FUNCTION public.can_access_class(target_class_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_global_admin()
    OR EXISTS (
      SELECT 1
      FROM public.classes c
      JOIN public.profiles p ON p.id = auth.uid() AND p.is_active = TRUE
      WHERE c.id = target_class_id
        AND c.school_id = p.school_id
        AND (
          p.role IN ('DIRETOR', 'COORDENADOR')
          OR c.teacher_id = p.id
          OR EXISTS (
            SELECT 1
            FROM public.class_members cm
            WHERE cm.class_id = c.id
              AND cm.profile_id = p.id
              AND cm.school_id = p.school_id
          )
        )
    );
$$;

-- =============================================================================
-- 5. ATIVAÇÃO DE ROW-LEVEL SECURITY (RLS) EM TODAS AS 14 TABELAS
-- =============================================================================

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_competencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.welcome_routines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_plan_checkins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- 6. POLÍTICAS RLS MULTI-TENANT, RBAC, BLOQUEIO DE GUEST E PROTEÇÃO DE MENORES
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 6.1 organizations
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS organizations_select_policy ON public.organizations;
CREATE POLICY organizations_select_policy ON public.organizations
  FOR SELECT
  USING (
    public.is_global_admin()
    OR id = public.current_user_school_id()
  );

DROP POLICY IF EXISTS organizations_write_admin_policy ON public.organizations;
CREATE POLICY organizations_write_admin_policy ON public.organizations
  FOR ALL
  USING (public.is_global_admin())
  WITH CHECK (public.is_global_admin());

-- -----------------------------------------------------------------------------
-- 6.2 profiles
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS profiles_select_policy ON public.profiles;
CREATE POLICY profiles_select_policy ON public.profiles
  FOR SELECT
  USING (
    public.is_global_admin()
    OR id = auth.uid()
    OR (
      school_id = public.current_user_school_id()
      AND public.current_user_role() IN ('DIRETOR', 'COORDENADOR', 'PROFESSOR')
    )
  );

DROP POLICY IF EXISTS profiles_insert_policy ON public.profiles;
CREATE POLICY profiles_insert_policy ON public.profiles
  FOR INSERT
  WITH CHECK (
    NOT public.is_external_guest()
    AND (
      public.is_global_admin()
      OR (
        public.current_user_role() = 'DIRETOR'
        AND school_id = public.current_user_school_id()
        AND role <> 'ADMIN'
      )
    )
  );

DROP POLICY IF EXISTS profiles_update_policy ON public.profiles;
CREATE POLICY profiles_update_policy ON public.profiles
  FOR UPDATE
  USING (
    NOT public.is_external_guest()
    AND (
      public.is_global_admin()
      OR (
        public.current_user_role() = 'DIRETOR'
        AND school_id = public.current_user_school_id()
        AND role <> 'ADMIN'
      )
    )
  )
  WITH CHECK (
    NOT public.is_external_guest()
    AND (
      public.is_global_admin()
      OR (
        public.current_user_role() = 'DIRETOR'
        AND school_id = public.current_user_school_id()
        AND role <> 'ADMIN'
      )
    )
  );

DROP POLICY IF EXISTS profiles_delete_policy ON public.profiles;
CREATE POLICY profiles_delete_policy ON public.profiles
  FOR DELETE
  USING (
    public.is_global_admin()
    OR (
      NOT public.is_external_guest()
      AND public.current_user_role() = 'DIRETOR'
      AND school_id = public.current_user_school_id()
      AND role <> 'ADMIN'
      AND id <> auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- 6.3 classes
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS classes_select_policy ON public.classes;
CREATE POLICY classes_select_policy ON public.classes
  FOR SELECT
  USING (
    public.is_global_admin()
    OR (
      school_id = public.current_user_school_id()
      AND (
        public.current_user_role() IN ('DIRETOR', 'COORDENADOR')
        OR teacher_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.class_members cm
          WHERE cm.class_id = classes.id
            AND cm.profile_id = auth.uid()
            AND cm.school_id = classes.school_id
        )
        OR EXISTS (
          SELECT 1 FROM public.students s
          WHERE s.class_id = classes.id
            AND s.id = public.current_user_student_id()
        )
      )
    )
  );

DROP POLICY IF EXISTS classes_insert_policy ON public.classes;
CREATE POLICY classes_insert_policy ON public.classes
  FOR INSERT
  WITH CHECK (
    public.can_write_in_school(school_id)
    AND public.current_user_role() IN ('ADMIN', 'DIRETOR', 'COORDENADOR', 'PROFESSOR')
  );

DROP POLICY IF EXISTS classes_update_policy ON public.classes;
CREATE POLICY classes_update_policy ON public.classes
  FOR UPDATE
  USING (
    public.can_write_in_school(school_id)
    AND public.can_access_class(id)
  )
  WITH CHECK (
    public.can_write_in_school(school_id)
  );

DROP POLICY IF EXISTS classes_delete_policy ON public.classes;
CREATE POLICY classes_delete_policy ON public.classes
  FOR DELETE
  USING (
    public.can_write_in_school(school_id)
    AND public.current_user_role() IN ('ADMIN', 'DIRETOR')
  );

-- -----------------------------------------------------------------------------
-- 6.4 class_members
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS class_members_select_policy ON public.class_members;
CREATE POLICY class_members_select_policy ON public.class_members
  FOR SELECT
  USING (
    public.is_global_admin()
    OR school_id = public.current_user_school_id()
  );

DROP POLICY IF EXISTS class_members_write_policy ON public.class_members;
CREATE POLICY class_members_write_policy ON public.class_members
  FOR ALL
  USING (
    public.can_write_in_school(school_id)
    AND public.current_user_role() IN ('ADMIN', 'DIRETOR', 'COORDENADOR')
  )
  WITH CHECK (
    public.can_write_in_school(school_id)
    AND public.current_user_role() IN ('ADMIN', 'DIRETOR', 'COORDENADOR')
  );

-- -----------------------------------------------------------------------------
-- 6.5 students (Proteção rigorosa de menores — LGPD Art. 14)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS students_select_policy ON public.students;
CREATE POLICY students_select_policy ON public.students
  FOR SELECT
  USING (
    public.is_global_admin()
    OR (
      school_id = public.current_user_school_id()
      AND (
        public.can_access_class(class_id)
        OR (
          public.current_user_role() = 'ALUNO'
          AND id = public.current_user_student_id()
        )
      )
    )
  );

DROP POLICY IF EXISTS students_insert_policy ON public.students;
CREATE POLICY students_insert_policy ON public.students
  FOR INSERT
  WITH CHECK (
    public.can_write_in_school(school_id)
    AND public.can_access_class(class_id)
  );

DROP POLICY IF EXISTS students_update_policy ON public.students;
CREATE POLICY students_update_policy ON public.students
  FOR UPDATE
  USING (
    public.can_write_in_school(school_id)
    AND public.can_access_class(class_id)
  )
  WITH CHECK (
    public.can_write_in_school(school_id)
    AND public.can_access_class(class_id)
  );

DROP POLICY IF EXISTS students_delete_policy ON public.students;
CREATE POLICY students_delete_policy ON public.students
  FOR DELETE
  USING (
    public.can_write_in_school(school_id)
    AND public.current_user_role() IN ('ADMIN', 'DIRETOR', 'COORDENADOR')
  );

-- -----------------------------------------------------------------------------
-- 6.6 competencies (Catálogo curricular de leitura para usuários autenticados)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS competencies_select_policy ON public.competencies;
CREATE POLICY competencies_select_policy ON public.competencies
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS competencies_write_admin_policy ON public.competencies;
CREATE POLICY competencies_write_admin_policy ON public.competencies
  FOR ALL
  USING (public.is_global_admin())
  WITH CHECK (public.is_global_admin());

-- -----------------------------------------------------------------------------
-- 6.7 activities (Banco nacional ATIVA + atividades autorais por escola)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS activities_select_policy ON public.activities;
CREATE POLICY activities_select_policy ON public.activities
  FOR SELECT
  USING (
    auth.uid() IS NOT NULL
    AND (
      school_id IS NULL
      OR public.is_global_admin()
      OR school_id = public.current_user_school_id()
    )
  );

DROP POLICY IF EXISTS activities_insert_policy ON public.activities;
CREATE POLICY activities_insert_policy ON public.activities
  FOR INSERT
  WITH CHECK (
    NOT public.is_external_guest()
    AND (
      public.is_global_admin()
      OR (
        school_id IS NOT NULL
        AND public.can_write_in_school(school_id)
      )
    )
  );

DROP POLICY IF EXISTS activities_update_policy ON public.activities;
CREATE POLICY activities_update_policy ON public.activities
  FOR UPDATE
  USING (
    NOT public.is_external_guest()
    AND (
      public.is_global_admin()
      OR (
        school_id IS NOT NULL
        AND public.can_write_in_school(school_id)
      )
    )
  )
  WITH CHECK (
    NOT public.is_external_guest()
    AND (
      public.is_global_admin()
      OR (
        school_id IS NOT NULL
        AND public.can_write_in_school(school_id)
      )
    )
  );

DROP POLICY IF EXISTS activities_delete_policy ON public.activities;
CREATE POLICY activities_delete_policy ON public.activities
  FOR DELETE
  USING (
    NOT public.is_external_guest()
    AND (
      public.is_global_admin()
      OR (
        school_id IS NOT NULL
        AND public.can_write_in_school(school_id)
        AND public.current_user_role() IN ('DIRETOR', 'COORDENADOR')
      )
    )
  );

-- -----------------------------------------------------------------------------
-- 6.8 activity_competencies
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS activity_competencies_select_policy ON public.activity_competencies;
CREATE POLICY activity_competencies_select_policy ON public.activity_competencies
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.activities a
      WHERE a.id = activity_competencies.activity_id
        AND (
          a.school_id IS NULL
          OR public.is_global_admin()
          OR a.school_id = public.current_user_school_id()
        )
    )
  );

DROP POLICY IF EXISTS activity_competencies_write_policy ON public.activity_competencies;
CREATE POLICY activity_competencies_write_policy ON public.activity_competencies
  FOR ALL
  USING (
    NOT public.is_external_guest()
    AND EXISTS (
      SELECT 1 FROM public.activities a
      WHERE a.id = activity_competencies.activity_id
        AND (
          public.is_global_admin()
          OR (a.school_id IS NOT NULL AND public.can_write_in_school(a.school_id))
        )
    )
  )
  WITH CHECK (
    NOT public.is_external_guest()
    AND EXISTS (
      SELECT 1 FROM public.activities a
      WHERE a.id = activity_competencies.activity_id
        AND (
          public.is_global_admin()
          OR (a.school_id IS NOT NULL AND public.can_write_in_school(a.school_id))
        )
    )
  );

-- -----------------------------------------------------------------------------
-- 6.9 welcome_routines (Momento 1 — Acolhimento)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS welcome_routines_select_policy ON public.welcome_routines;
CREATE POLICY welcome_routines_select_policy ON public.welcome_routines
  FOR SELECT
  USING (
    auth.uid() IS NOT NULL
    AND (
      school_id IS NULL
      OR public.is_global_admin()
      OR school_id = public.current_user_school_id()
    )
  );

DROP POLICY IF EXISTS welcome_routines_write_policy ON public.welcome_routines;
CREATE POLICY welcome_routines_write_policy ON public.welcome_routines
  FOR ALL
  USING (
    NOT public.is_external_guest()
    AND (
      public.is_global_admin()
      OR (school_id IS NOT NULL AND public.can_write_in_school(school_id))
    )
  )
  WITH CHECK (
    NOT public.is_external_guest()
    AND (
      public.is_global_admin()
      OR (school_id IS NOT NULL AND public.can_write_in_school(school_id))
    )
  );

-- -----------------------------------------------------------------------------
-- 6.10 assessments (MAPA)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS assessments_select_policy ON public.assessments;
CREATE POLICY assessments_select_policy ON public.assessments
  FOR SELECT
  USING (
    public.is_global_admin()
    OR (
      school_id = public.current_user_school_id()
      AND (
        public.can_access_class(class_id)
        OR (
          public.current_user_role() = 'ALUNO'
          AND EXISTS (
            SELECT 1 FROM public.students s
            WHERE s.id = public.current_user_student_id()
              AND s.class_id = assessments.class_id
          )
        )
      )
    )
  );

DROP POLICY IF EXISTS assessments_insert_policy ON public.assessments;
CREATE POLICY assessments_insert_policy ON public.assessments
  FOR INSERT
  WITH CHECK (
    public.can_write_in_school(school_id)
    AND public.can_access_class(class_id)
  );

DROP POLICY IF EXISTS assessments_update_policy ON public.assessments;
CREATE POLICY assessments_update_policy ON public.assessments
  FOR UPDATE
  USING (
    public.can_write_in_school(school_id)
    AND public.can_access_class(class_id)
  )
  WITH CHECK (
    public.can_write_in_school(school_id)
    AND public.can_access_class(class_id)
  );

DROP POLICY IF EXISTS assessments_delete_policy ON public.assessments;
CREATE POLICY assessments_delete_policy ON public.assessments
  FOR DELETE
  USING (
    public.can_write_in_school(school_id)
    AND public.can_access_class(class_id)
  );

-- -----------------------------------------------------------------------------
-- 6.11 assessment_results (Dados sensíveis de menores — LGPD Art. 14)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS assessment_results_select_policy ON public.assessment_results;
CREATE POLICY assessment_results_select_policy ON public.assessment_results
  FOR SELECT
  USING (
    public.is_global_admin()
    OR (
      school_id = public.current_user_school_id()
      AND (
        public.can_access_class(class_id)
        OR (
          public.current_user_role() = 'ALUNO'
          AND student_id = public.current_user_student_id()
        )
      )
    )
  );

DROP POLICY IF EXISTS assessment_results_insert_policy ON public.assessment_results;
CREATE POLICY assessment_results_insert_policy ON public.assessment_results
  FOR INSERT
  WITH CHECK (
    public.can_write_in_school(school_id)
    AND public.can_access_class(class_id)
  );

DROP POLICY IF EXISTS assessment_results_update_policy ON public.assessment_results;
CREATE POLICY assessment_results_update_policy ON public.assessment_results
  FOR UPDATE
  USING (
    public.can_write_in_school(school_id)
    AND public.can_access_class(class_id)
  )
  WITH CHECK (
    public.can_write_in_school(school_id)
    AND public.can_access_class(class_id)
  );

DROP POLICY IF EXISTS assessment_results_delete_policy ON public.assessment_results;
CREATE POLICY assessment_results_delete_policy ON public.assessment_results
  FOR DELETE
  USING (
    public.can_write_in_school(school_id)
    AND public.current_user_role() IN ('ADMIN', 'DIRETOR', 'COORDENADOR')
  );

-- -----------------------------------------------------------------------------
-- 6.12 lesson_plans
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS lesson_plans_select_policy ON public.lesson_plans;
CREATE POLICY lesson_plans_select_policy ON public.lesson_plans
  FOR SELECT
  USING (
    public.is_global_admin()
    OR (
      school_id = public.current_user_school_id()
      AND public.current_user_role() <> 'ALUNO'
      AND public.can_access_class(class_id)
    )
  );

DROP POLICY IF EXISTS lesson_plans_insert_policy ON public.lesson_plans;
CREATE POLICY lesson_plans_insert_policy ON public.lesson_plans
  FOR INSERT
  WITH CHECK (
    public.can_write_in_school(school_id)
    AND public.can_access_class(class_id)
  );

DROP POLICY IF EXISTS lesson_plans_update_policy ON public.lesson_plans;
CREATE POLICY lesson_plans_update_policy ON public.lesson_plans
  FOR UPDATE
  USING (
    public.can_write_in_school(school_id)
    AND public.can_access_class(class_id)
  )
  WITH CHECK (
    public.can_write_in_school(school_id)
    AND public.can_access_class(class_id)
  );

DROP POLICY IF EXISTS lesson_plans_delete_policy ON public.lesson_plans;
CREATE POLICY lesson_plans_delete_policy ON public.lesson_plans
  FOR DELETE
  USING (
    public.can_write_in_school(school_id)
    AND public.can_access_class(class_id)
  );

-- -----------------------------------------------------------------------------
-- 6.13 lesson_plan_checkins (Check-in Formativo de Aula — bloqueado p/ Guest e Aluno)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS lesson_plan_checkins_select_policy ON public.lesson_plan_checkins;
CREATE POLICY lesson_plan_checkins_select_policy ON public.lesson_plan_checkins
  FOR SELECT
  USING (
    public.is_global_admin()
    OR (
      school_id = public.current_user_school_id()
      AND public.current_user_role() <> 'ALUNO'
      AND public.can_access_class(class_id)
    )
  );

DROP POLICY IF EXISTS lesson_plan_checkins_insert_policy ON public.lesson_plan_checkins;
CREATE POLICY lesson_plan_checkins_insert_policy ON public.lesson_plan_checkins
  FOR INSERT
  WITH CHECK (
    public.can_write_in_school(school_id)
    AND public.can_access_class(class_id)
  );

DROP POLICY IF EXISTS lesson_plan_checkins_update_policy ON public.lesson_plan_checkins;
CREATE POLICY lesson_plan_checkins_update_policy ON public.lesson_plan_checkins
  FOR UPDATE
  USING (
    public.can_write_in_school(school_id)
    AND public.current_user_role() IN ('ADMIN', 'DIRETOR', 'COORDENADOR')
  )
  WITH CHECK (
    public.can_write_in_school(school_id)
    AND public.current_user_role() IN ('ADMIN', 'DIRETOR', 'COORDENADOR')
  );

DROP POLICY IF EXISTS lesson_plan_checkins_delete_policy ON public.lesson_plan_checkins;
CREATE POLICY lesson_plan_checkins_delete_policy ON public.lesson_plan_checkins
  FOR DELETE
  USING (
    public.is_global_admin()
  );

-- -----------------------------------------------------------------------------
-- 6.14 audit_logs (Trilha LGPD Art. 14 — Append-Only / Sem UPDATE ou DELETE)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS audit_logs_select_policy ON public.audit_logs;
CREATE POLICY audit_logs_select_policy ON public.audit_logs
  FOR SELECT
  USING (
    public.is_global_admin()
    OR (
      public.current_user_role() = 'DIRETOR'
      AND NOT public.is_external_guest()
      AND school_id = public.current_user_school_id()
    )
  );

DROP POLICY IF EXISTS audit_logs_insert_policy ON public.audit_logs;
CREATE POLICY audit_logs_insert_policy ON public.audit_logs
  FOR INSERT
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND (
      public.is_global_admin()
      OR school_id = public.current_user_school_id()
    )
  );

-- Nenhuma política de UPDATE ou DELETE é concedida em audit_logs, garantindo imutabilidade via RLS.
