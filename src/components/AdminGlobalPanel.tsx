import React, { useState, useMemo, useEffect } from 'react';
import {
  ShieldCheck,
  UserPlus,
  Key,
  Copy,
  Check,
  Search,
  Filter,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  AlertTriangle,
  School,
  Users,
  GraduationCap,
  Sparkles,
  Building2,
  Building,
  CheckCircle2,
  X,
  Mail,
  Phone,
  MapPin,
  FileText,
  Clock,
  Layers,
  Calendar,
  Briefcase,
  BookOpen,
  MoreVertical,
  Edit3,
  Save,
  Trash2,
  ListPlus,
  ArrowRight,
  MessageSquare,
  RotateCcw,
} from 'lucide-react';
import type {
  BulkStudentCreationResponse,
  BulkStudentInputRow,
  ClassRoom,
  Organization,
  User,
  UserRole,
} from '../types/index.ts';
import { hasAdminAccess } from '../types/index.ts';
import { api } from '../services/api.ts';
import { calculateAgeFromBirthDate, parseBirthDateToIso } from '../data/allCompetencyBank.ts';

export type CadastroTipo =
  | 'organizacao'
  | 'turma'
  | 'diretor'
  | 'coordenador'
  | 'professor'
  | 'aluno';

interface AdminGlobalPanelProps {
  currentUser: User;
  usersList: User[];
  classes: ClassRoom[];
  organizations: Organization[];
  onUserCreated: (user: User) => void;
  onStudentsBulkCreated?: (result: BulkStudentCreationResponse) => void;
  onUserUpdated: (user: User) => void;
  onUserDeleted?: (userId: string) => void;
  onClassCreated?: (newClass: ClassRoom) => void;
  onOrganizationCreated?: (newOrg: Organization) => void;
}

function formatBirthDateBR(iso?: string): string {
  if (!iso) return '—';
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function parseBulkStudentsText(rawText: string): {
  validRows: BulkStudentInputRow[];
  invalidLines: Array<{ line: number; raw: string; reason: string }>;
} {
  const lines = rawText.split(/\r?\n/);
  const validRows: BulkStudentInputRow[] = [];
  const invalidLines: Array<{ line: number; raw: string; reason: string }> = [];

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    const parts = trimmed
      .split(/[,;\t]/)
      .map((p) => p.trim())
      .filter(Boolean);

    const name = parts[0] || '';
    const datePart = parts[1] || '';

    if (name.length < 2) {
      invalidLines.push({
        line: idx + 1,
        raw: trimmed,
        reason: 'Nome do aluno muito curto.',
      });
      return;
    }

    if (datePart) {
      const iso = parseBirthDateToIso(datePart);
      if (!iso) {
        invalidLines.push({
          line: idx + 1,
          raw: trimmed,
          reason: `Data inválida ("${datePart}"). Use DD/MM/AAAA.`,
        });
        return;
      }
      validRows.push({ name, birth_date: iso });
      return;
    }

    validRows.push({ name });
  });

  return { validRows, invalidLines };
}

export const AdminGlobalPanel: React.FC<AdminGlobalPanelProps> = ({
  currentUser,
  usersList,
  classes,
  organizations,
  onUserCreated,
  onStudentsBulkCreated,
  onUserUpdated,
  onUserDeleted,
  onClassCreated,
  onOrganizationCreated,
}) => {
  // Primary Registration Type Filter
  const [cadastroTipo, setCadastroTipo] = useState<CadastroTipo>('professor');

  // FORM 1: Organização / Escola
  const [orgName, setOrgName] = useState('');
  const [orgCnpj, setOrgCnpj] = useState('');
  const [orgPhone, setOrgPhone] = useState('');
  const [orgEmail, setOrgEmail] = useState('');
  const [orgContactPerson, setOrgContactPerson] = useState('');
  const [orgCep, setOrgCep] = useState('');
  const [orgStreet, setOrgStreet] = useState('');
  const [orgNumber, setOrgNumber] = useState('');
  const [orgNeighborhood, setOrgNeighborhood] = useState('');
  const [orgCity, setOrgCity] = useState('');
  const [orgState, setOrgState] = useState('SP');

  // FORM 2: Turma
  const [turmaSchoolId, setTurmaSchoolId] = useState<string>(organizations[0]?.id || 'org-1');
  const [turmaName, setTurmaName] = useState('');
  const [turmaShift, setTurmaShift] = useState<'Matutino' | 'Vespertino' | 'Integral' | 'Noturno'>('Matutino');
  const [turmaGrade, setTurmaGrade] = useState('1º e 2º Ano (Fundamental I)');
  const [turmaYear, setTurmaYear] = useState('2026');

  // FORM 3: Equipe (Diretor, Coordenador, Professor)
  const [staffSchoolId, setStaffSchoolId] = useState<string>(organizations[0]?.id || 'org-1');
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffSpecialty, setStaffSpecialty] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffAllClasses, setStaffAllClasses] = useState(false);
  const [staffSelectedClasses, setStaffSelectedClasses] = useState<string[]>([]);

  // FORM 4: Aluno (Individual & Lote)
  const [alunoMode, setAlunoMode] = useState<'single' | 'bulk'>('single');
  const [alunoSchoolId, setAlunoSchoolId] = useState<string>(organizations[0]?.id || 'org-1');
  const [alunoName, setAlunoName] = useState('');
  const [alunoEmail, setAlunoEmail] = useState('');
  const [alunoBirthDate, setAlunoBirthDate] = useState<string>('');
  const [alunoClassId, setAlunoClassId] = useState<string>('');
  const [alunoPassword, setAlunoPassword] = useState('');
  const [bulkStudentsText, setBulkStudentsText] = useState('');

  // Submission & Feedback State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Success Card / Modais de Credenciais Emitidas
  const [newlyCreatedUser, setNewlyCreatedUser] = useState<User | null>(null);
  const [credentialsModalUser, setCredentialsModalUser] = useState<User | null>(null);
  const [credentialsModalMode, setCredentialsModalMode] = useState<'created' | 'reset'>('created');
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);
  const [bulkResultModal, setBulkResultModal] = useState<BulkStudentCreationResponse | null>(null);
  const [newlyCreatedOrg, setNewlyCreatedOrg] = useState<Organization | null>(null);
  const [newlyCreatedClass, setNewlyCreatedClass] = useState<ClassRoom | null>(null);
  const [showPassword, setShowPassword] = useState(true);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const isCurrentUserMaster = hasAdminAccess(currentUser);

  // Audit Tab & Filter States
  const [auditTab, setAuditTab] = useState<'users' | 'organizations' | 'classes'>('users');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'blocked'>('all');

  // Helper: Available classes filtered by selected school
  const turmasStaffFiltered = useMemo(() => {
    return classes.filter((c) => {
      if (c.school_id) return c.school_id === staffSchoolId;
      // Default fallback match if school_id isn't explicitly set
      const org = organizations.find((o) => o.id === staffSchoolId);
      return org && c.school_name === org.name;
    });
  }, [classes, staffSchoolId, organizations]);

  const turmasAlunoFiltered = useMemo(() => {
    return classes.filter((c) => {
      if (c.school_id) return c.school_id === alunoSchoolId;
      const org = organizations.find((o) => o.id === alunoSchoolId);
      return org && c.school_name === org.name;
    });
  }, [classes, alunoSchoolId, organizations]);

  // Handle class checkbox toggling for staff
  const toggleStaffClassSelection = (classId: string) => {
    setStaffSelectedClasses((prev) =>
      prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId]
    );
  };

  // Copy helper
  const handleCopyText = (text: string, fieldKey: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField(null), 2500);
  };

  // Atalho direto para aba Turma já com a escola selecionada (fricção zero)
  const handleGoToCreateTurma = (schoolId: string) => {
    setFormError(null);
    setTurmaSchoolId(schoolId);
    setCadastroTipo('turma');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const alunoComputedAge = useMemo(
    () => calculateAgeFromBirthDate(alunoBirthDate),
    [alunoBirthDate]
  );

  const bulkParsedPreview = useMemo(
    () => parseBulkStudentsText(bulkStudentsText),
    [bulkStudentsText]
  );

  const previewInstitutionalLogin = (fullName: string): string => {
    const honorifics = new Set(['prof', 'profa', 'professor', 'professora', 'dr', 'dra', 'sr', 'sra']);
    const rawTokens = fullName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const tokens =
      rawTokens.length > 2 && honorifics.has(rawTokens[0]) ? rawTokens.slice(1) : rawTokens;
    if (tokens.length === 0) return '';
    const base = tokens.length === 1 ? tokens[0] : `${tokens[0]}.${tokens[tokens.length - 1]}`;
    return `${base}@atiiva.com`;
  };

  const buildWhatsAppCredentialMessage = (user: User): string => {
    const credentialValue = user.issued_credential || user.temporaryPassword || '(solicite ao Administrador Master)';
    const isStudent = String(user.role || '').toUpperCase() === 'ALUNO';
    const lines = [
      `*Acesso Institucional — Plataforma ATIIVA*`,
      `Nome: ${user.name}`,
      `Escola: ${user.schoolName}`,
    ];
    if (isStudent) {
      lines.push(`Matrícula: ${user.registration_number || '—'}`);
      lines.push(`PIN de Acesso (4 dígitos): ${credentialValue}`);
      lines.push(`Como entrar: informe sua Matrícula e o PIN de 4 dígitos na tela de login da ATIIVA.`);
    } else {
      lines.push(`Login Institucional: ${user.email}`);
      lines.push(`PIN de Acesso (6 dígitos): ${credentialValue}`);
      if (user.registration_number) {
        lines.push(`Matrícula: ${user.registration_number}`);
      }
      lines.push(`Como entrar: informe seu Login @atiiva.com e o PIN de 6 dígitos na tela de login da ATIIVA.`);
    }
    return lines.join('\n');
  };

  // Master-only: Redefinir PIN (4 dígitos para ALUNO, 6 dígitos para Equipe)
  const handleResetUserPin = async (userToReset: User) => {
    if (!isCurrentUserMaster) return;
    setResettingUserId(userToReset.id);
    setFormError(null);
    setActionFeedback(null);
    try {
      const res = await api.resetUserCredential(userToReset.id);
      onUserUpdated(res.user);
      setCredentialsModalMode('reset');
      setCredentialsModalUser({
        ...res.user,
        issued_credential: res.issued_credential,
      });
      setActionFeedback(`Novo PIN gerado com sucesso para ${res.user.name}.`);
      setTimeout(() => setActionFeedback(null), 4500);
    } catch (err: any) {
      setFormError(err.message || 'Erro ao redefinir o PIN do usuário.');
    } finally {
      setResettingUserId(null);
    }
  };

  // Toggle user status (Revoke/Block/Unblock)
  const handleToggleStatus = async (userToToggle: User) => {
    if (userToToggle.id === currentUser.id) {
      alert('Você não pode revogar ou bloquear o seu próprio acesso master de administrador.');
      return;
    }

    try {
      const updated = await api.toggleUserStatus(userToToggle.id);
      onUserUpdated(updated);
      const actionLabel = updated.status === 'blocked' ? 'bloqueado/revogado' : 'desbloqueado/ativo';
      setActionFeedback(`Acesso de ${updated.name} foi alterado para ${actionLabel}.`);
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err: any) {
      alert(err.message || 'Erro ao alterar status.');
    }
  };

  // User Actions Dropdown & Edit Modal State
  const [activeMenuUserId, setActiveMenuUserId] = useState<string | null>(null);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [userToDelete, setUserToDelete] = useState<User | null>(null);
  const [deleteAdminPassword, setDeleteAdminPassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editGoogleEmail, setEditGoogleEmail] = useState('');
  const [editRegistrationNumber, setEditRegistrationNumber] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('PROFESSOR');
  const [editSchoolId, setEditSchoolId] = useState('');
  const [editAllowedTeams, setEditAllowedTeams] = useState<string[]>([]);
  const [editAllClasses, setEditAllClasses] = useState(false);
  const [editPhone, setEditPhone] = useState('');
  const [editSpecialty, setEditSpecialty] = useState('');
  const [editAge, setEditAge] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editStatus, setEditStatus] = useState<'active' | 'blocked'>('active');
  const [isUpdatingUser, setIsUpdatingUser] = useState(false);
  const [showEditPassword, setShowEditPassword] = useState(false);

  // Close 3-dots dropdown when clicking outside
  useEffect(() => {
    const handleGlobalClick = () => {
      setActiveMenuUserId(null);
    };
    window.addEventListener('click', handleGlobalClick);
    return () => window.removeEventListener('click', handleGlobalClick);
  }, []);

  // Exclusão definitiva de cadastro com verificação estrita de credenciais de Administrador
  const handleConfirmDelete = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!userToDelete) return;

    if (!deleteAdminPassword.trim()) {
      setDeleteError('Por favor, digite a senha do Administrador para autorizar a exclusão.');
      return;
    }

    setIsDeleting(true);
    setDeleteError(null);

    try {
      await api.deleteUser(userToDelete.id, deleteAdminPassword.trim());
      if (onUserDeleted) {
        onUserDeleted(userToDelete.id);
      }
      setActionFeedback(`Cadastro de "${userToDelete.name}" (${userToDelete.email}) excluído definitivamente com sucesso.`);
      setTimeout(() => setActionFeedback(null), 4500);
      setUserToDelete(null);
      setDeleteAdminPassword('');
    } catch (err: any) {
      setDeleteError(err.message || 'Erro ao excluir cadastro com as credenciais fornecidas.');
    } finally {
      setIsDeleting(false);
    }
  };

  const openEditModal = (user: User) => {
    setActiveMenuUserId(null);
    setEditingUser(user);
    setEditName(user.name);
    setEditEmail(user.email);
    setEditGoogleEmail(user.googleEmail || '');
    setEditRegistrationNumber(user.registration_number || '');
    setEditRole(user.role);
    setEditSchoolId(user.school_id || organizations[0]?.id || 'org-1');
    const isAll = user.allowedTeams?.includes('*') || user.role === 'DIRETOR' || user.role === 'ADMIN';
    setEditAllClasses(isAll);
    setEditAllowedTeams(user.allowedTeams || []);
    setEditPhone(user.phone || '');
    setEditSpecialty(user.specialty || '');
    setEditAge(user.age ? String(user.age) : '');
    setEditPassword(user.temporaryPassword || '');
    setEditStatus(user.status || 'active');
    setShowEditPassword(false);
  };

  const toggleEditClassSelection = (classId: string) => {
    setEditAllowedTeams((prev) =>
      prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId]
    );
  };

  const turmasEditFiltered = useMemo(() => {
    return classes.filter((c) => {
      if (c.school_id) return c.school_id === editSchoolId;
      const org = organizations.find((o) => o.id === editSchoolId);
      return org && c.school_name === org.name;
    });
  }, [classes, editSchoolId, organizations]);

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const isEditingStudent = String(editRole || '').toUpperCase() === 'ALUNO';
    if (!editName.trim() || (!isEditingStudent && !editEmail.trim())) {
      setFormError(
        isEditingStudent
          ? 'O nome do aluno é obrigatório.'
          : 'Nome e E-mail são campos obrigatórios para membros da equipe.'
      );
      return;
    }

    const normalizedEmail = editEmail.trim().toLowerCase();
    if (normalizedEmail) {
      const emailConflict = usersList.some(
        (u) => u.id !== editingUser.id && (u.email || '').trim().toLowerCase() === normalizedEmail
      );
      if (emailConflict) {
        setFormError(
          `O e-mail "${normalizedEmail}" já pertence a outro usuário cadastrado no sistema.`
        );
        return;
      }
    }

    setIsUpdatingUser(true);
    try {
      const selectedOrg = organizations.find((o) => o.id === editSchoolId);
      const schoolName = selectedOrg?.name || editingUser.schoolName;

      const finalAllowedTeams =
        editAllClasses || editRole === 'DIRETOR' || editRole === 'ADMIN'
          ? ['*']
          : editAllowedTeams;

      const updates: Partial<User> = {
        name: editName.trim(),
        email: editEmail.trim().toLowerCase(),
        googleEmail: editGoogleEmail.trim() ? editGoogleEmail.trim().toLowerCase() : undefined,
        registration_number: editRegistrationNumber.trim() || editingUser.registration_number,
        role: editRole,
        school_id: editSchoolId,
        schoolName,
        allowedTeams: finalAllowedTeams,
        phone: editPhone.trim(),
        specialty: editSpecialty.trim(),
        age: editAge ? Number(editAge) : undefined,
        temporaryPassword: editPassword.trim() || editingUser.temporaryPassword,
        status: editStatus,
      };

      const updated = await api.updateUser(editingUser.id, updates);
      onUserUpdated(updated);
      setActionFeedback(`Cadastro de "${updated.name}" atualizado com sucesso!`);
      setTimeout(() => setActionFeedback(null), 4000);
      setEditingUser(null);
    } catch (err: any) {
      alert(err.message || 'Erro ao atualizar dados do usuário.');
    } finally {
      setIsUpdatingUser(false);
    }
  };

  // 1. Submit Organização / Escola
  const handleSubmitOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim()) return;

    setIsSubmitting(true);
    setActionFeedback(null);
    setNewlyCreatedUser(null);
    setNewlyCreatedClass(null);

    try {
      const payload = {
        name: orgName.trim(),
        cnpj: orgCnpj.trim(),
        phone: orgPhone.trim(),
        email: orgEmail.trim().toLowerCase(),
        contact_person: orgContactPerson.trim(),
        address: {
          street: orgStreet.trim(),
          number: orgNumber.trim(),
          neighborhood: orgNeighborhood.trim(),
          city: orgCity.trim(),
          state: orgState.trim().toUpperCase(),
          zipCode: orgCep.trim(),
        },
      };

      const created = await api.createOrganization(payload);
      if (onOrganizationCreated) onOrganizationCreated(created);

      setNewlyCreatedOrg(created);
      setOrgName('');
      setOrgCnpj('');
      setOrgPhone('');
      setOrgEmail('');
      setOrgContactPerson('');
      setOrgCep('');
      setOrgStreet('');
      setOrgNumber('');
      setOrgNeighborhood('');
      setOrgCity('');

      // Auto-set as selected school for other forms
      setTurmaSchoolId(created.id);
      setStaffSchoolId(created.id);
      setAlunoSchoolId(created.id);

      setActionFeedback(`Organização "${created.name}" cadastrada com sucesso!`);
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err: any) {
      alert(err.message || 'Erro ao cadastrar organização.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 2. Submit Turma
  const handleSubmitTurma = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!turmaName.trim()) return;

    setIsSubmitting(true);
    setActionFeedback(null);
    setNewlyCreatedUser(null);
    setNewlyCreatedOrg(null);

    try {
      const selectedSchool = organizations.find((o) => o.id === turmaSchoolId);
      const schoolName = selectedSchool?.name || 'Escola Municipal de Tempo Integral Futuro Ativo';

      const payload = {
        name: turmaName.trim(),
        grade_level: turmaGrade.trim(),
        shift: turmaShift,
        academic_year: Number(turmaYear) || 2026,
        school_id: turmaSchoolId,
        school_name: schoolName,
      };

      const created = await api.createClass(payload);
      if (onClassCreated) onClassCreated(created);

      setNewlyCreatedClass(created);
      setTurmaName('');

      setActionFeedback(`Turma "${created.name}" cadastrada e vinculada à ${schoolName}!`);
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err: any) {
      alert(err.message || 'Erro ao cadastrar turma.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 3. Submit Equipe (Diretor, Coordenador, Professor — gera login único @atiiva.com + PIN 6 dígitos e salva e-mail em contact_email)
  const handleSubmitStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!staffName.trim()) return;

    const normalizedContactEmail = staffEmail.trim().toLowerCase();

    setIsSubmitting(true);
    setActionFeedback(null);
    setNewlyCreatedOrg(null);
    setNewlyCreatedClass(null);

    try {
      const selectedSchool = organizations.find((o) => o.id === staffSchoolId);
      const schoolName = selectedSchool?.name || 'Escola Municipal de Tempo Integral Futuro Ativo';

      const targetRole: UserRole =
        cadastroTipo === 'diretor'
          ? 'DIRETOR'
          : cadastroTipo === 'coordenador'
          ? 'COORDENADOR'
          : 'PROFESSOR';

      let allowedTeams: string[] = ['*'];
      if (targetRole === 'DIRETOR') {
        allowedTeams = staffAllClasses
          ? ['*']
          : staffSelectedClasses.length > 0
          ? staffSelectedClasses
          : ['*'];
      } else {
        // Coordenador / Professor
        allowedTeams = staffAllClasses
          ? ['*']
          : staffSelectedClasses.length > 0
          ? staffSelectedClasses
          : turmasStaffFiltered.length > 0
          ? [turmasStaffFiltered[0].id]
          : ['class-1'];
      }

      const created = await api.createUser({
        name: staffName.trim(),
        contact_email: normalizedContactEmail || undefined,
        password: staffPassword.trim() || undefined,
        schoolName,
        school_id: staffSchoolId,
        role: targetRole,
        allowedTeams,
        phone: staffPhone.trim(),
        specialty:
          staffSpecialty.trim() ||
          (targetRole === 'DIRETOR'
            ? 'Direção Escolar & Gestão Institucional'
            : targetRole === 'COORDENADOR'
            ? 'Coordenação Pedagógica'
            : 'Docência e Mediação ZDP'),
      });

      onUserCreated(created);
      setNewlyCreatedUser(created);
      setCredentialsModalMode('created');
      setCredentialsModalUser(created);
      setShowPassword(true);

      // Reset
      setStaffName('');
      setStaffEmail('');
      setStaffPhone('');
      setStaffSpecialty('');
      setStaffPassword('');
      setStaffSelectedClasses([]);
      setStaffAllClasses(false);

      setActionFeedback(`Login ${created.email} e PIN de 6 dígitos gerados com sucesso!`);
      setTimeout(() => setActionFeedback(null), 4500);
    } catch (err: any) {
      setFormError(err.message || 'Erro ao registrar membro da equipe.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 4. Submit Aluno Individual (E-mail 100% opcional, Data de Nascimento e PIN 4 dígitos automático)
  const handleSubmitAluno = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!alunoName.trim()) return;

    const normalizedEmail = alunoEmail.trim().toLowerCase();
    if (normalizedEmail) {
      const emailExists = usersList.some(
        (u) => (u.email || '').trim().toLowerCase() === normalizedEmail
      );
      if (emailExists) {
        setFormError(
          `O e-mail "${normalizedEmail}" já está cadastrado no sistema. Deixe em branco para gerar acesso apenas por Matrícula + PIN.`
        );
        return;
      }
    }

    setIsSubmitting(true);
    setActionFeedback(null);
    setNewlyCreatedOrg(null);
    setNewlyCreatedClass(null);

    try {
      const selectedSchool = organizations.find((o) => o.id === alunoSchoolId);
      const schoolName = selectedSchool?.name || 'Escola Municipal de Tempo Integral Futuro Ativo';

      const resolvedClassId =
        alunoClassId ||
        (turmasAlunoFiltered.length > 0 ? turmasAlunoFiltered[0].id : classes[0]?.id || 'class-1');

      const computedAge = calculateAgeFromBirthDate(alunoBirthDate) ?? 8;

      const created = await api.createUser({
        name: alunoName.trim(),
        email: normalizedEmail || undefined,
        password: alunoPassword.trim() || undefined,
        schoolName,
        school_id: alunoSchoolId,
        role: 'ALUNO',
        allowedTeams: [resolvedClassId],
        birth_date: alunoBirthDate || undefined,
        age: computedAge,
        specialty: `Estudante Matriculado • ${computedAge} anos`,
      });

      onUserCreated(created);
      setNewlyCreatedUser(created);
      setCredentialsModalMode('created');
      setCredentialsModalUser(created);
      setShowPassword(true);

      setAlunoName('');
      setAlunoEmail('');
      setAlunoPassword('');
      setAlunoBirthDate('');

      setActionFeedback(
        `Aluno cadastrado! Matrícula ${created.registration_number} e PIN gerados com sucesso.`
      );
      setTimeout(() => setActionFeedback(null), 4500);
    } catch (err: any) {
      setFormError(err.message || 'Erro ao registrar aluno.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 4b. Submit Cadastro Rápido em Lote de Alunos (POST /api/students/bulk)
  const handleSubmitBulkAlunos = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const resolvedClassId = alunoClassId || turmasAlunoFiltered[0]?.id || '';
    if (!resolvedClassId) {
      setFormError('Selecione ou crie uma turma para a escola antes de cadastrar alunos em lote.');
      return;
    }

    const { validRows, invalidLines } = parseBulkStudentsText(bulkStudentsText);
    if (invalidLines.length > 0) {
      const first = invalidLines[0];
      setFormError(`Linha ${first.line}: ${first.reason} ("${first.raw}")`);
      return;
    }
    if (validRows.length === 0) {
      setFormError('Cole ao menos 1 aluno no formato "Nome Completo, DD/MM/AAAA".');
      return;
    }

    setIsSubmitting(true);
    setActionFeedback(null);
    setNewlyCreatedOrg(null);
    setNewlyCreatedClass(null);

    try {
      const result = await api.createStudentsBulk({
        school_id: alunoSchoolId,
        class_id: resolvedClassId,
        students: validRows,
      });

      if (onStudentsBulkCreated) {
        onStudentsBulkCreated(result);
      } else {
        for (const item of result.created) {
          onUserCreated(item.user);
        }
      }

      setBulkResultModal(result);
      setBulkStudentsText('');
      setActionFeedback(
        `${result.count} aluno(s) matriculado(s) na turma ${result.class_name} com PINs gerados!`
      );
      setTimeout(() => setActionFeedback(null), 5000);
    } catch (err: any) {
      setFormError(err.message || 'Erro ao processar cadastro em lote de alunos.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtered users for table
  const filteredUsers = usersList.filter((u) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      u.name.toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.registration_number && u.registration_number.toLowerCase().includes(q)) ||
      (u.schoolName && u.schoolName.toLowerCase().includes(q));

    const matchesRole = roleFilter === 'all' || u.role.toUpperCase() === roleFilter.toUpperCase();
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && u.status !== 'blocked') ||
      (statusFilter === 'blocked' && u.status === 'blocked');

    return matchesSearch && matchesRole && matchesStatus;
  });

  // Filtered classes for table
  const filteredClasses = classes.filter((c) => {
    const q = searchQuery.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.grade_level.toLowerCase().includes(q) ||
      c.shift.toLowerCase().includes(q) ||
      (c.school_name && c.school_name.toLowerCase().includes(q))
    );
  });

  // Filtered organizations for table
  const filteredOrgs = organizations.filter((o) => {
    const q = searchQuery.toLowerCase();
    return (
      o.name.toLowerCase().includes(q) ||
      (o.cnpj && o.cnpj.includes(q)) ||
      (o.address?.city && o.address.city.toLowerCase().includes(q)) ||
      (o.contact_person && o.contact_person.toLowerCase().includes(q))
    );
  });

  // Role Badge Styling Helper
  const getRoleBadge = (role: UserRole) => {
    const r = role.toUpperCase();
    switch (r) {
      case 'ADMIN':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
            <span>Admin Global</span>
          </span>
        );
      case 'DIRETOR':
      case 'DIRECTOR':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-900 border border-purple-300">
            <Building className="w-3.5 h-3.5 text-purple-600" />
            <span>Diretor(a)</span>
          </span>
        );
      case 'COORDENADOR':
      case 'COORDINATOR':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-900 border border-indigo-300">
            <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
            <span>Coordenador(a)</span>
          </span>
        );
      case 'PROFESSOR':
      case 'TEACHER':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-900 border border-blue-300">
            <Users className="w-3.5 h-3.5 text-blue-600" />
            <span>Professor(a)</span>
          </span>
        );
      case 'ALUNO':
      case 'STUDENT':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
            <GraduationCap className="w-3.5 h-3.5 text-emerald-600" />
            <span>Aluno(a)</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300">
            <span>{role}</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-16">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 w-64 h-64 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-bold uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <span>Painel de Governança & Administração Global ATIVA</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight font-['Outfit']">
              Gestão Multi-Escolas, Turmas e Credenciais RBAC
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm max-w-3xl leading-relaxed">
              Estruturação institucional da rede: cadastre organizações escolares, turmas com turnos e
              emita matrículas autenticadas para diretores, coordenadores, professores e alunos com filtragem hierárquica.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/15 text-center min-w-[100px]">
              <span className="block text-2xl font-black text-amber-300 font-['Outfit']">
                {organizations.length}
              </span>
              <span className="text-[10px] text-slate-300 font-bold uppercase tracking-wider">
                Escolas
              </span>
            </div>
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/15 text-center min-w-[100px]">
              <span className="block text-2xl font-black text-blue-300 font-['Outfit']">
                {classes.length}
              </span>
              <span className="text-[10px] text-slate-300 font-bold uppercase tracking-wider">
                Turmas
              </span>
            </div>
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/15 text-center min-w-[100px]">
              <span className="block text-2xl font-black text-emerald-300 font-['Outfit']">
                {usersList.length}
              </span>
              <span className="text-[10px] text-slate-300 font-bold uppercase tracking-wider">
                Usuários
              </span>
            </div>
          </div>
        </div>

        {/* Global Feedback Banner */}
        {actionFeedback && (
          <div className="mt-6 flex items-center gap-2.5 p-3.5 bg-emerald-500/20 border border-emerald-400/40 rounded-2xl text-emerald-200 text-xs font-medium animate-fadeIn">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{actionFeedback}</span>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* SECTION: TIPO DE CADASTRO (FILTRO SEGMENTADO & FORMULÁRIOS DINÂMICOS)    */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
        <div>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 block">
                Módulo 1: Central de Cadastros Estruturados
              </span>
              <h2 className="text-xl font-extrabold text-slate-900 font-['Outfit']">
                Selecione o Tipo de Cadastro
              </h2>
            </div>
            <span className="text-xs text-slate-500 font-medium">
              A hierarquia seleciona a Organização para filtrar turmas disponíveis
            </span>
          </div>

          {/* FILTRO DE TIPO DE CADASTRO COM 6 OPÇÕES EXATAS */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mt-5">
            {/* 1. Organização / Escola */}
            <button
              type="button"
              onClick={() => {
                setCadastroTipo('organizacao');
                setNewlyCreatedUser(null);
                setNewlyCreatedOrg(null);
                setNewlyCreatedClass(null);
              }}
              className={`p-3.5 rounded-2xl border text-left transition flex flex-col justify-between gap-2 cursor-pointer ${
                cadastroTipo === 'organizacao'
                  ? 'bg-amber-50/70 border-amber-500 ring-2 ring-amber-500/20 text-amber-950 shadow-xs'
                  : 'bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    cadastroTipo === 'organizacao'
                      ? 'bg-amber-500 text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  <Building2 className="w-4 h-4" />
                </div>
                {cadastroTipo === 'organizacao' && (
                  <Check className="w-4 h-4 text-amber-600 font-black" />
                )}
              </div>
              <div>
                <span className="font-extrabold text-xs block">Organização</span>
                <span className="text-[10px] text-slate-500 font-medium leading-none">
                  Escola / Polo
                </span>
              </div>
            </button>

            {/* 2. Turma */}
            <button
              type="button"
              onClick={() => {
                setCadastroTipo('turma');
                setNewlyCreatedUser(null);
                setNewlyCreatedOrg(null);
                setNewlyCreatedClass(null);
              }}
              className={`p-3.5 rounded-2xl border text-left transition flex flex-col justify-between gap-2 cursor-pointer ${
                cadastroTipo === 'turma'
                  ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20 text-blue-950 shadow-xs'
                  : 'bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    cadastroTipo === 'turma'
                      ? 'bg-blue-500 text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  <School className="w-4 h-4" />
                </div>
                {cadastroTipo === 'turma' && <Check className="w-4 h-4 text-blue-600 font-black" />}
              </div>
              <div>
                <span className="font-extrabold text-xs block">Turma</span>
                <span className="text-[10px] text-slate-500 font-medium leading-none">
                  Turnos & Anos
                </span>
              </div>
            </button>

            {/* 3. Diretor */}
            <button
              type="button"
              onClick={() => {
                setCadastroTipo('diretor');
                setStaffAllClasses(true);
                setNewlyCreatedUser(null);
                setNewlyCreatedOrg(null);
                setNewlyCreatedClass(null);
              }}
              className={`p-3.5 rounded-2xl border text-left transition flex flex-col justify-between gap-2 cursor-pointer ${
                cadastroTipo === 'diretor'
                  ? 'bg-purple-50/70 border-purple-500 ring-2 ring-purple-500/20 text-purple-950 shadow-xs'
                  : 'bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    cadastroTipo === 'diretor'
                      ? 'bg-purple-600 text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  <Building className="w-4 h-4" />
                </div>
                {cadastroTipo === 'diretor' && (
                  <Check className="w-4 h-4 text-purple-600 font-black" />
                )}
              </div>
              <div>
                <span className="font-extrabold text-xs block">Diretor(a)</span>
                <span className="text-[10px] text-slate-500 font-medium leading-none">
                  Gestão Geral
                </span>
              </div>
            </button>

            {/* 4. Coordenador */}
            <button
              type="button"
              onClick={() => {
                setCadastroTipo('coordenador');
                setStaffAllClasses(false);
                setNewlyCreatedUser(null);
                setNewlyCreatedOrg(null);
                setNewlyCreatedClass(null);
              }}
              className={`p-3.5 rounded-2xl border text-left transition flex flex-col justify-between gap-2 cursor-pointer ${
                cadastroTipo === 'coordenador'
                  ? 'bg-indigo-50/70 border-indigo-500 ring-2 ring-indigo-500/20 text-indigo-950 shadow-xs'
                  : 'bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    cadastroTipo === 'coordenador'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                </div>
                {cadastroTipo === 'coordenador' && (
                  <Check className="w-4 h-4 text-indigo-600 font-black" />
                )}
              </div>
              <div>
                <span className="font-extrabold text-xs block">Coordenador(a)</span>
                <span className="text-[10px] text-slate-500 font-medium leading-none">
                  Supervisão BNCC
                </span>
              </div>
            </button>

            {/* 5. Professor */}
            <button
              type="button"
              onClick={() => {
                setCadastroTipo('professor');
                setStaffAllClasses(false);
                setNewlyCreatedUser(null);
                setNewlyCreatedOrg(null);
                setNewlyCreatedClass(null);
              }}
              className={`p-3.5 rounded-2xl border text-left transition flex flex-col justify-between gap-2 cursor-pointer ${
                cadastroTipo === 'professor'
                  ? 'bg-cyan-50/70 border-cyan-500 ring-2 ring-cyan-500/20 text-cyan-950 shadow-xs'
                  : 'bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    cadastroTipo === 'professor'
                      ? 'bg-cyan-600 text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  <Users className="w-4 h-4" />
                </div>
                {cadastroTipo === 'professor' && (
                  <Check className="w-4 h-4 text-cyan-600 font-black" />
                )}
              </div>
              <div>
                <span className="font-extrabold text-xs block">Professor(a)</span>
                <span className="text-[10px] text-slate-500 font-medium leading-none">
                  Docência & MAPA
                </span>
              </div>
            </button>

            {/* 6. Aluno */}
            <button
              type="button"
              onClick={() => {
                setCadastroTipo('aluno');
                setNewlyCreatedUser(null);
                setNewlyCreatedOrg(null);
                setNewlyCreatedClass(null);
              }}
              className={`p-3.5 rounded-2xl border text-left transition flex flex-col justify-between gap-2 cursor-pointer ${
                cadastroTipo === 'aluno'
                  ? 'bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/20 text-emerald-950 shadow-xs'
                  : 'bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    cadastroTipo === 'aluno'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  <GraduationCap className="w-4 h-4" />
                </div>
                {cadastroTipo === 'aluno' && (
                  <Check className="w-4 h-4 text-emerald-600 font-black" />
                )}
              </div>
              <div>
                <span className="font-extrabold text-xs block">Aluno(a)</span>
                <span className="text-[10px] text-slate-500 font-medium leading-none">
                  Estudante ZDP
                </span>
              </div>
            </button>
          </div>
        </div>

        {/* ----------------------------------------------------------------- */}
        {/* FORM 1: ORGANIZAÇÃO / ESCOLA                                     */}
        {/* ----------------------------------------------------------------- */}
        {cadastroTipo === 'organizacao' && (
          <form onSubmit={handleSubmitOrg} className="space-y-6 pt-3 border-t border-slate-100">
            <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
              <Building2 className="w-4 h-4 text-amber-600" />
              <span>Cadastro de Nova Organização / Escola</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Nome da Escola */}
              <div className="space-y-1.5 md:col-span-2">
                <label className="text-xs font-bold text-slate-700">
                  Nome da Organização / Escola <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="Ex: Escola Municipal de Tempo Integral Futuro Ativo"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              {/* CNPJ */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">CNPJ Institucional</label>
                <div className="relative">
                  <FileText className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    value={orgCnpj}
                    onChange={(e) => setOrgCnpj(e.target.value)}
                    placeholder="00.000.000/0001-00"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              {/* Contato Telefone */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Telefone / Contato</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    value={orgPhone}
                    onChange={(e) => setOrgPhone(e.target.value)}
                    placeholder="(11) 3214-5678"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              {/* E-mail Institucional */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">E-mail Institucional</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="email"
                    value={orgEmail}
                    onChange={(e) => setOrgEmail(e.target.value)}
                    placeholder="contato@escola.gov.br"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              {/* Responsável Institucional */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Responsável / Direção Geral
                </label>
                <div className="relative">
                  <Briefcase className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    value={orgContactPerson}
                    onChange={(e) => setOrgContactPerson(e.target.value)}
                    placeholder="Ex: Dra. Maria Helena Guimarães"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>
            </div>

            {/* Bloco de Endereço Completo */}
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <MapPin className="w-4 h-4 text-amber-600" />
                <span>Endereço da Unidade Escolar</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                {/* CEP */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">CEP</label>
                  <input
                    type="text"
                    value={orgCep}
                    onChange={(e) => setOrgCep(e.target.value)}
                    placeholder="01042-000"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {/* Logradouro / Rua */}
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[11px] font-bold text-slate-600">
                    Logradouro / Avenida / Rua
                  </label>
                  <input
                    type="text"
                    value={orgStreet}
                    onChange={(e) => setOrgStreet(e.target.value)}
                    placeholder="Av. Tiradentes"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {/* Número */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Número</label>
                  <input
                    type="text"
                    value={orgNumber}
                    onChange={(e) => setOrgNumber(e.target.value)}
                    placeholder="1420"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {/* Bairro */}
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[11px] font-bold text-slate-600">Bairro</label>
                  <input
                    type="text"
                    value={orgNeighborhood}
                    onChange={(e) => setOrgNeighborhood(e.target.value)}
                    placeholder="Jardins / Centro"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {/* Cidade */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Cidade</label>
                  <input
                    type="text"
                    value={orgCity}
                    onChange={(e) => setOrgCity(e.target.value)}
                    placeholder="São Paulo"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {/* UF */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">UF / Estado</label>
                  <select
                    value={orgState}
                    onChange={(e) => setOrgState(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="SP">São Paulo (SP)</option>
                    <option value="RJ">Rio de Janeiro (RJ)</option>
                    <option value="MG">Minas Gerais (MG)</option>
                    <option value="BA">Bahia (BA)</option>
                    <option value="PR">Paraná (PR)</option>
                    <option value="RS">Rio Grande do Sul (RS)</option>
                    <option value="PE">Pernambuco (PE)</option>
                    <option value="CE">Ceará (CE)</option>
                    <option value="DF">Distrito Federal (DF)</option>
                    <option value="GO">Goiás (GO)</option>
                    <option value="SC">Santa Catarina (SC)</option>
                    <option value="AM">Amazonas (AM)</option>
                    <option value="PA">Pará (PA)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={isSubmitting || !orgName.trim()}
                className="px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Building2 className="w-4 h-4" />
                <span>{isSubmitting ? 'Cadastrando...' : 'Cadastrar Organização / Escola'}</span>
              </button>
            </div>
          </form>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* FORM 2: TURMA                                                    */}
        {/* ----------------------------------------------------------------- */}
        {cadastroTipo === 'turma' && (
          <form onSubmit={handleSubmitTurma} className="space-y-6 pt-3 border-t border-slate-100">
            <div className="flex items-center gap-2 text-blue-900 font-bold text-sm">
              <School className="w-4 h-4 text-blue-600" />
              <span>Cadastro de Nova Turma & Vínculo Institucional</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Campo para escolher a escola */}
              <div className="space-y-1.5 md:col-span-2">
                <label className="text-xs font-bold text-slate-700">
                  Organização / Escola de Vínculo <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <select
                    value={turmaSchoolId}
                    onChange={(e) => setTurmaSchoolId(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {organizations.map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name} {org.cnpj ? `(CNPJ: ${org.cnpj})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Turno */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Turno <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <select
                    value={turmaShift}
                    onChange={(e) =>
                      setTurmaShift(
                        e.target.value as 'Matutino' | 'Vespertino' | 'Integral' | 'Noturno'
                      )
                    }
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="Matutino">Matutino (Manhã)</option>
                    <option value="Vespertino">Vespertino (Tarde)</option>
                    <option value="Integral">Integral (Tempo Integral)</option>
                    <option value="Noturno">Noturno (Noite)</option>
                  </select>
                </div>
              </div>

              {/* Nome da Turma */}
              <div className="space-y-1.5 md:col-span-2">
                <label className="text-xs font-bold text-slate-700">
                  Nome da Turma <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <School className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    required
                    value={turmaName}
                    onChange={(e) => setTurmaName(e.target.value)}
                    placeholder="Ex: Turma 102 - Exploradores da Leitura"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Ano / Série */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Etapa / Ano Escolar</label>
                <input
                  type="text"
                  value={turmaGrade}
                  onChange={(e) => setTurmaGrade(e.target.value)}
                  placeholder="Ex: 1º e 2º Ano (Fundamental I)"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Ano Letivo */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Ano Letivo</label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="number"
                    value={turmaYear}
                    onChange={(e) => setTurmaYear(e.target.value)}
                    placeholder="2026"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={isSubmitting || !turmaName.trim()}
                className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <School className="w-4 h-4" />
                <span>{isSubmitting ? 'Cadastrando...' : 'Cadastrar Turma'}</span>
              </button>
            </div>
          </form>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* FORM 3: DIRETOR, COORDENADOR E PROFESSOR                          */}
        {/* ----------------------------------------------------------------- */}
        {(cadastroTipo === 'diretor' ||
          cadastroTipo === 'coordenador' ||
          cadastroTipo === 'professor') && (
          <form onSubmit={handleSubmitStaff} className="space-y-6 pt-3 border-t border-slate-100">
            <div className="flex items-center gap-2 font-bold text-sm">
              {cadastroTipo === 'diretor' && (
                <>
                  <Building className="w-4 h-4 text-purple-600" />
                  <span className="text-purple-900">
                    Cadastro de Diretor(a) & Emissão de Matrícula
                  </span>
                </>
              )}
              {cadastroTipo === 'coordenador' && (
                <>
                  <BookOpen className="w-4 h-4 text-indigo-600" />
                  <span className="text-indigo-900">
                    Cadastro de Coordenador(a) & Emissão de Matrícula
                  </span>
                </>
              )}
              {cadastroTipo === 'professor' && (
                <>
                  <Users className="w-4 h-4 text-cyan-600" />
                  <span className="text-cyan-900">
                    Cadastro de Professor(a) & Emissão de Matrícula
                  </span>
                </>
              )}
            </div>

            {formError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start justify-between gap-3"
              >
                <span>{formError}</span>
                <button
                  type="button"
                  onClick={() => setFormError(null)}
                  className="text-rose-500 hover:text-rose-700 cursor-pointer shrink-0"
                  aria-label="Fechar aviso"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* SELEÇÃO DA ORGANIZAÇÃO PRIMEIRO (REGRA FUNDAMENTAL) */}
            <div className="p-4 rounded-2xl bg-indigo-50/50 border border-indigo-200 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-indigo-950 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-indigo-600" />
                  <span>1. Seleção da Organização / Escola</span>
                  <span className="text-rose-500">*</span>
                </label>
                <span className="text-[11px] text-indigo-700 font-semibold">
                  (Filtra automaticamente as turmas vinculadas)
                </span>
              </div>

              <select
                value={staffSchoolId}
                onChange={(e) => {
                  setStaffSchoolId(e.target.value);
                  setStaffSelectedClasses([]);
                }}
                className="w-full px-3.5 py-2.5 bg-white border border-indigo-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name} {org.cnpj ? `— CNPJ: ${org.cnpj}` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* CAMPOS PESSOAIS: Nome, Email, Contato */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Nome */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Nome Completo <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder={
                    cadastroTipo === 'diretor'
                      ? 'Ex: Maria Helena Guimarães'
                      : cadastroTipo === 'coordenador'
                      ? 'Ex: Fernando Rocha'
                      : 'Ex: Clarice Lispector'
                  }
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {staffName.trim() && (
                  <p className="text-[11px] text-indigo-700 font-mono">
                    Login institucional previsto: {previewInstitutionalLogin(staffName)}
                  </p>
                )}
              </div>

              {/* E-mail de Contato (salvo em contact_email; login @atiiva.com é gerado automaticamente) */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center justify-between gap-2">
                  <span>E-mail de Contato</span>
                  <span className="text-[10px] text-slate-500 font-normal">Opcional · login @atiiva.com é automático</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="email"
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    placeholder="contato@outlook.com ou nome@escola.gov.br"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Contato (Telefone/WhatsApp) */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Contato / WhatsApp</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    value={staffPhone}
                    onChange={(e) => setStaffPhone(e.target.value)}
                    placeholder="(11) 98765-4321"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Especialidade / Cargo */}
              <div className="space-y-1.5 md:col-span-2 lg:col-span-2">
                <label className="text-xs font-bold text-slate-700">Cargo / Especialidade</label>
                <input
                  type="text"
                  value={staffSpecialty}
                  onChange={(e) => setStaffSpecialty(e.target.value)}
                  placeholder={
                    cadastroTipo === 'diretor'
                      ? 'Ex: Gestão Escolar e Políticas Públicas ODS 4'
                      : cadastroTipo === 'coordenador'
                      ? 'Ex: Supervisão Pedagógica & Articulação BNCC'
                      : 'Ex: Alfabetização & Letramento (1º ao 3º Ano)'
                  }
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* PIN Inicial de 6 dígitos (Opcional — gerado automaticamente) */}
              <div className="space-y-1.5 md:col-span-2 lg:col-span-1">
                <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                  <span>PIN Inicial (6 dígitos)</span>
                  <span className="text-[10px] text-slate-400 font-normal">Opcional</span>
                </label>
                <div className="relative">
                  <Key className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    value={staffPassword}
                    onChange={(e) => setStaffPassword(e.target.value)}
                    placeholder="PIN 6 dígitos automático"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            </div>

            {/* SELEÇÃO DAS TURMAS DA ESCOLA OU TODAS AS TURMAS */}
            <div className="space-y-2.5 pt-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-indigo-600" />
                  <span>2. Vínculo de Turmas na Organização Selecionada</span>
                </label>

                {/* Opção Rápida: Todas as Turmas */}
                <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-indigo-900 bg-indigo-50 px-3 py-1.5 rounded-xl border border-indigo-200 hover:bg-indigo-100 transition">
                  <input
                    type="checkbox"
                    checked={staffAllClasses}
                    onChange={(e) => setStaffAllClasses(e.target.checked)}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Acesso a Todas as Turmas da Escola</span>
                </label>
              </div>

              {!staffAllClasses && (
                <div>
                  {turmasStaffFiltered.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed">
                      Nenhuma turma cadastrada para esta organização ainda. Você pode marcar{' '}
                      <strong>"Acesso a Todas as Turmas"</strong> ou cadastrar uma turma na{' '}
                      <button
                        type="button"
                        onClick={() => handleGoToCreateTurma(staffSchoolId)}
                        className="inline-flex items-center gap-1 font-bold text-amber-950 underline decoration-amber-600 underline-offset-2 hover:text-indigo-700 cursor-pointer"
                      >
                        <span>aba Turma</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      .
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 mt-2">
                      {turmasStaffFiltered.map((cls) => {
                        const isSelected = staffSelectedClasses.includes(cls.id);
                        return (
                          <div
                            key={cls.id}
                            onClick={() => toggleStaffClassSelection(cls.id)}
                            className={`p-3 rounded-xl border text-xs cursor-pointer transition flex items-center justify-between ${
                              isSelected
                                ? 'bg-indigo-50 border-indigo-500 text-indigo-950 font-bold'
                                : 'bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-700'
                            }`}
                          >
                            <div>
                              <span className="block font-bold">{cls.name}</span>
                              <span className="text-[10px] text-slate-500 block">
                                {cls.grade_level} • Turno {cls.shift}
                              </span>
                            </div>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {}}
                              className="rounded text-indigo-600"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={isSubmitting || !staffName.trim()}
                className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <UserPlus className="w-4 h-4" />
                <span>
                  {isSubmitting
                    ? 'Gerando acesso...'
                    : `Cadastrar ${
                        cadastroTipo === 'diretor'
                          ? 'Diretor(a)'
                          : cadastroTipo === 'coordenador'
                          ? 'Coordenador(a)'
                          : 'Professor(a)'
                      } (@atiiva.com + PIN)`}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* FORM 4: ALUNO (INDIVIDUAL OU CADASTRO RÁPIDO EM LOTE)             */}
        {/* ----------------------------------------------------------------- */}
        {cadastroTipo === 'aluno' && (
          <div className="space-y-6 pt-3 border-t border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                <GraduationCap className="w-4 h-4 text-emerald-600" />
                <span>Cadastro de Aluno · Matrícula & PIN de 4 dígitos (LGPD Art. 14)</span>
              </div>

              {/* Segmented Toggle: Individual vs Lote */}
              <div
                className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start sm:self-auto"
                role="tablist"
                aria-label="Modo de cadastro de aluno"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={alunoMode === 'single'}
                  onClick={() => {
                    setAlunoMode('single');
                    setFormError(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    alunoMode === 'single'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Cadastro Individual
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={alunoMode === 'bulk'}
                  onClick={() => {
                    setAlunoMode('bulk');
                    setFormError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    alunoMode === 'bulk'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ListPlus className="w-3.5 h-3.5" />
                  <span>Cadastro Rápido em Lote</span>
                </button>
              </div>
            </div>

            {formError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start justify-between gap-3"
              >
                <span>{formError}</span>
                <button
                  type="button"
                  onClick={() => setFormError(null)}
                  className="text-rose-500 hover:text-rose-700 cursor-pointer shrink-0"
                  aria-label="Fechar aviso"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* SELEÇÃO DA ESCOLA PRIMEIRO (COMPARTILHADA ENTRE INDIVIDUAL E LOTE) */}
            <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <label className="text-xs font-extrabold text-emerald-950 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-emerald-600" />
                  <span>1. Seleção da Organização / Escola</span>
                  <span className="text-rose-500">*</span>
                </label>
                <span className="text-[11px] text-emerald-700 font-semibold">
                  Carrega somente as turmas desta escola
                </span>
              </div>

              <select
                value={alunoSchoolId}
                onChange={(e) => {
                  setAlunoSchoolId(e.target.value);
                  setAlunoClassId('');
                  setFormError(null);
                }}
                className="w-full px-3.5 py-2.5 bg-white border border-emerald-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name} {org.cnpj ? `— CNPJ: ${org.cnpj}` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* SELEÇÃO DE TURMA COM ATALHO CLICÁVEL QUANDO NÃO HOUVER TURMA */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between gap-2">
                <span>
                  2. Turma na Escola Selecionada <span className="text-rose-500">*</span>
                </span>
                <span className="text-[11px] text-slate-500 font-normal tabular-nums">
                  {turmasAlunoFiltered.length} turma(s) disponível(is)
                </span>
              </label>

              {turmasAlunoFiltered.length === 0 ? (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    Esta escola ainda não possui turmas cadastradas. Por favor, acesse a{' '}
                    <button
                      type="button"
                      onClick={() => handleGoToCreateTurma(alunoSchoolId)}
                      className="inline-flex items-center gap-1 font-bold text-amber-950 underline decoration-amber-600 underline-offset-2 hover:text-emerald-800 cursor-pointer"
                    >
                      <span>aba Turma</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>{' '}
                    para criar uma turma vinculada a esta escola antes de matricular alunos.
                  </div>
                  <button
                    type="button"
                    onClick={() => handleGoToCreateTurma(alunoSchoolId)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Criar Turma Agora</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <select
                  value={alunoClassId || turmasAlunoFiltered[0]?.id || ''}
                  onChange={(e) => setAlunoClassId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {turmasAlunoFiltered.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} — {cls.grade_level} (Turno: {cls.shift})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {alunoMode === 'single' ? (
              <form onSubmit={handleSubmitAluno} className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Nome */}
                  <div className="space-y-1.5 md:col-span-2">
                    <label className="text-xs font-bold text-slate-700">
                      Nome Completo do Aluno <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={alunoName}
                      onChange={(e) => setAlunoName(e.target.value)}
                      placeholder="Ex: Sofia Mendes"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  {/* Data de Nascimento (substitui Idade estática) */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 flex items-center justify-between gap-2">
                      <span>Data de Nascimento</span>
                      {alunoComputedAge !== null && (
                        <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">
                          {alunoComputedAge} anos
                        </span>
                      )}
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                      <input
                        type="date"
                        value={alunoBirthDate}
                        onChange={(e) => setAlunoBirthDate(e.target.value)}
                        max={new Date().toISOString().split('T')[0]}
                        className="w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  {/* PIN / Senha Opcional */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                      <span>PIN / Senha</span>
                      <span className="text-[10px] text-slate-500 font-normal">Opcional</span>
                    </label>
                    <div className="relative">
                      <Key className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        value={alunoPassword}
                        onChange={(e) => setAlunoPassword(e.target.value)}
                        placeholder="PIN 4 dígitos automático"
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  {/* E-mail 100% Opcional */}
                  <div className="space-y-1.5 md:col-span-2 lg:col-span-4">
                    <label className="text-xs font-bold text-slate-700 flex items-center justify-between gap-2">
                      <span>E-mail do Aluno / Responsável</span>
                      <span className="text-[11px] text-emerald-700 font-medium">
                        100% Opcional · O aluno entra com Matrícula + PIN
                      </span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                      <input
                        type="email"
                        value={alunoEmail}
                        onChange={(e) => setAlunoEmail(e.target.value)}
                        placeholder="Deixe vazio se o aluno não tiver e-mail (LGPD Art. 14)"
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={
                      isSubmitting || !alunoName.trim() || turmasAlunoFiltered.length === 0
                    }
                    className="px-6 py-2.5 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <GraduationCap className="w-4 h-4" />
                    <span>
                      {isSubmitting ? 'Emitindo...' : 'Cadastrar Aluno e Gerar Matrícula + PIN'}
                    </span>
                  </button>
                </div>
              </form>
            ) : (
              /* MODO CADASTRO RÁPIDO EM LOTE */
              <form onSubmit={handleSubmitBulkAlunos} className="space-y-4">
                <div className="space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <label
                      htmlFor="bulk-students-textarea"
                      className="text-xs font-bold text-slate-700"
                    >
                      Cole 1 aluno por linha no formato{' '}
                      <span className="font-mono text-emerald-800">Nome Completo, DD/MM/AAAA</span>
                    </label>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {bulkParsedPreview.validRows.length} aluno(s) pronto(s)
                      {bulkParsedPreview.invalidLines.length > 0 &&
                        ` · ${bulkParsedPreview.invalidLines.length} linha(s) com aviso`}
                    </span>
                  </div>

                  <textarea
                    id="bulk-students-textarea"
                    rows={7}
                    value={bulkStudentsText}
                    onChange={(e) => {
                      setBulkStudentsText(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder={`Ana Clara Silva, 14/03/2016\nLucas Gabriel Santos, 22/08/2015\nSofia Oliveira, 05/11/2016`}
                    className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono leading-relaxed text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />

                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Todas as matrículas (<span className="font-mono">ATV-2026-XXXX</span>) e PINs
                    numéricos de 4 dígitos serão gerados de uma só vez, sem exigir e-mail dos
                    estudantes. A idade é calculada automaticamente pela data de nascimento para o
                    ponto de partida do MAPA.
                  </p>

                  {bulkParsedPreview.invalidLines.length > 0 && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                      <p className="font-bold">Verifique antes de enviar:</p>
                      {bulkParsedPreview.invalidLines.slice(0, 3).map((err) => (
                        <p key={err.line} className="text-[11px]">
                          Linha {err.line}: {err.reason}
                        </p>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={
                      isSubmitting ||
                      turmasAlunoFiltered.length === 0 ||
                      bulkParsedPreview.validRows.length === 0 ||
                      bulkParsedPreview.invalidLines.length > 0
                    }
                    className="px-6 py-2.5 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <ListPlus className="w-4 h-4" />
                    <span>
                      {isSubmitting
                        ? 'Gerando Matrículas e PINs...'
                        : `Cadastrar ${bulkParsedPreview.validRows.length || ''} Aluno(s) em Lote`}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* CARD DE FEEDBACK: CREDENCIAIS OU REGISTROS RECÉM-CRIADOS                 */}
      {/* ========================================================================= */}
      {newlyCreatedUser && (
        <div className="bg-gradient-to-br from-emerald-50 via-teal-50 to-blue-50 border-2 border-emerald-300 rounded-3xl p-6 sm:p-8 shadow-md relative overflow-hidden animate-fadeIn">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-md">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[11px] font-extrabold text-emerald-800 uppercase tracking-wider block">
                  Cadastro Concluído com Sucesso
                </span>
                <h3 className="text-xl font-extrabold text-slate-900 font-['Outfit']">
                  Credenciais Oficiais Emitidas
                </h3>
              </div>
            </div>

            <button
              onClick={() => setNewlyCreatedUser(null)}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-white/80 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Matrícula */}
            <div className="bg-white p-4 rounded-2xl border border-emerald-200 space-y-1 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Número de Matrícula Institucional
              </span>
              <div className="flex items-center justify-between">
                <span className="text-base font-black text-indigo-900 tracking-wider font-mono">
                  {newlyCreatedUser.registration_number}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(newlyCreatedUser.registration_number || '', 'matrícula')
                  }
                  className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                  title="Copiar Matrícula"
                >
                  {copiedField === 'matrícula' ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Nome & Perfil */}
            <div className="bg-white p-4 rounded-2xl border border-emerald-200 space-y-1 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Usuário & Perfil Atribuído
              </span>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 truncate">
                  {newlyCreatedUser.name}
                </span>
                {getRoleBadge(newlyCreatedUser.role)}
              </div>
            </div>

            {/* E-mail */}
            <div className="bg-white p-4 rounded-2xl border border-emerald-200 space-y-1 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                E-mail de Acesso
              </span>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 truncate">
                  {newlyCreatedUser.email || 'Sem e-mail (Matrícula + PIN)'}
                </span>
                {newlyCreatedUser.email && (
                  <button
                    type="button"
                    onClick={() => handleCopyText(newlyCreatedUser.email, 'email')}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer shrink-0"
                    title="Copiar E-mail"
                  >
                    {copiedField === 'email' ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Senha Temporária / PIN */}
            <div className="bg-white p-4 rounded-2xl border border-emerald-200 space-y-1 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                {String(newlyCreatedUser.role).toUpperCase() === 'ALUNO'
                  ? 'PIN de Acesso (4 dígitos)'
                  : 'Senha Provisória Gerada'}
              </span>
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-slate-900 tabular-nums">
                  {showPassword
                    ? newlyCreatedUser.issued_credential ||
                      newlyCreatedUser.temporaryPassword ||
                      '—'
                    : '••••••••'}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                    title={showPassword ? 'Ocultar Senha/PIN' : 'Ver Senha/PIN'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        newlyCreatedUser.issued_credential ||
                          newlyCreatedUser.temporaryPassword ||
                          '',
                        'senha'
                      )
                    }
                    className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                    title="Copiar Senha/PIN"
                  >
                    {copiedField === 'senha' ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between flex-wrap gap-3">
            <span className="text-xs text-slate-600">
              Escola: <strong>{newlyCreatedUser.schoolName}</strong>
            </span>

            <button
              type="button"
              onClick={() =>
                handleCopyText(buildWhatsAppCredentialMessage(newlyCreatedUser), 'all')
              }
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-xs"
            >
              {copiedField === 'all' ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Credenciais Copiadas!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copiar Credenciais (WhatsApp)</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* FEEDBACK ORGANIZAÇÃO RECÉM-CRIADA */}
      {newlyCreatedOrg && (
        <div className="bg-amber-50 border border-amber-300 rounded-3xl p-6 shadow-sm flex items-start justify-between gap-4 animate-fadeIn">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase text-amber-800 tracking-wider block">
                Nova Organização Escolar Cadastrada
              </span>
              <h4 className="text-base font-extrabold text-slate-900 font-['Outfit']">
                {newlyCreatedOrg.name}
              </h4>
              <p className="text-xs text-slate-600 mt-0.5">
                {newlyCreatedOrg.cnpj ? `CNPJ: ${newlyCreatedOrg.cnpj} • ` : ''}
                {newlyCreatedOrg.address?.city ? `Cidade: ${newlyCreatedOrg.address.city}/${newlyCreatedOrg.address.state || 'UF'}` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={() => setNewlyCreatedOrg(null)}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* FEEDBACK TURMA RECÉM-CRIADA */}
      {newlyCreatedClass && (
        <div className="bg-blue-50 border border-blue-300 rounded-3xl p-6 shadow-sm flex items-start justify-between gap-4 animate-fadeIn">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <School className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase text-blue-800 tracking-wider block">
                Nova Turma Cadastrada & Vinculada
              </span>
              <h4 className="text-base font-extrabold text-slate-900 font-['Outfit']">
                {newlyCreatedClass.name}
              </h4>
              <p className="text-xs text-slate-600 mt-0.5">
                Turno: {newlyCreatedClass.shift} • {newlyCreatedClass.grade_level} • Escola: {newlyCreatedClass.school_name}
              </p>
            </div>
          </div>
          <button
            onClick={() => setNewlyCreatedClass(null)}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION: AUDITORIA E GESTÃO GERAL (ABAS: USUÁRIOS, ESCOLAS, TURMAS)      */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 block">
              Módulo 2: Painel de Auditoria & Governança Institucional
            </span>
            <h2 className="text-xl font-extrabold text-slate-900 font-['Outfit']">
              Registros Ativos no Ecossistema ATIVA
            </h2>
          </div>

          {/* Abas de Auditoria */}
          <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-2xl shrink-0">
            <button
              onClick={() => setAuditTab('users')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                auditTab === 'users'
                  ? 'bg-white text-indigo-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-indigo-600" />
              <span>Usuários ({usersList.length})</span>
            </button>

            <button
              onClick={() => setAuditTab('organizations')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                auditTab === 'organizations'
                  ? 'bg-white text-amber-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 text-amber-600" />
              <span>Organizações ({organizations.length})</span>
            </button>

            <button
              onClick={() => setAuditTab('classes')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                auditTab === 'classes'
                  ? 'bg-white text-blue-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <School className="w-3.5 h-3.5 text-blue-600" />
              <span>Turmas ({classes.length})</span>
            </button>
          </div>
        </div>

        {/* Busca e Filtros Universais */}
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                auditTab === 'users'
                  ? 'Buscar por nome, e-mail, número de matrícula ou escola...'
                  : auditTab === 'organizations'
                  ? 'Buscar por nome da escola, CNPJ, cidade ou responsável...'
                  : 'Buscar por nome da turma, turno, escola ou etapa escolar...'
              }
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {auditTab === 'users' && (
            <>
              {/* Filtro por Cargo */}
              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="all">Todos os Cargos</option>
                  <option value="ADMIN">Admin Global</option>
                  <option value="DIRETOR">Diretores</option>
                  <option value="COORDENADOR">Coordenadores</option>
                  <option value="PROFESSOR">Professores</option>
                  <option value="ALUNO">Alunos</option>
                </select>
              </div>

              {/* Filtro por Status */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 w-full sm:w-auto"
              >
                <option value="all">Todos os Status</option>
                <option value="active">Apenas Ativos</option>
                <option value="blocked">Apenas Bloqueados</option>
              </select>
            </>
          )}
        </div>

        {/* ----------------------------------------------------------------- */}
        {/* TABELA 1: USUÁRIOS                                               */}
        {/* ----------------------------------------------------------------- */}
        {auditTab === 'users' && (
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Matrícula</th>
                  <th className="py-3 px-4">Nome & Contato</th>
                  <th className="py-3 px-4">Organização / Escola</th>
                  <th className="py-3 px-4">Perfil</th>
                  <th className="py-3 px-4">Turmas Atribuídas</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Governança</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      Nenhum usuário encontrado com os filtros aplicados.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => {
                    const isBlocked = user.status === 'blocked';
                    const isMasterAdmin = user.id === 'user-admin';

                    return (
                      <tr
                        key={user.id}
                        className={`transition hover:bg-slate-50/80 ${
                          isBlocked ? 'bg-rose-50/40 opacity-75' : ''
                        }`}
                      >
                        {/* Matrícula */}
                        <td className="py-3.5 px-4 font-mono font-bold text-indigo-900 whitespace-nowrap">
                          {user.registration_number || 'ATV-2026-0000'}
                        </td>

                        {/* Nome & Contato */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <img
                              src={
                                user.avatar ||
                                'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
                              }
                              alt={user.name}
                              className="w-7 h-7 rounded-full object-cover shrink-0 border border-slate-200"
                            />
                            <div>
                              <span className="font-bold text-slate-900 block">{user.name}</span>
                              <span className="text-[11px] text-slate-600 font-mono block">
                                {user.email || 'Acesso por Matrícula + PIN'}
                              </span>
                              {user.contact_email && (
                                <span className="text-[10px] text-slate-400 block">
                                  Contato: {user.contact_email}
                                </span>
                              )}
                              {user.phone && (
                                <span className="text-[10px] text-slate-500 font-medium block">
                                  Tel: {user.phone}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Escola */}
                        <td className="py-3.5 px-4 text-slate-600 max-w-[200px] truncate">
                          {user.schoolName || 'Escola Municipal de Tempo Integral Futuro Ativo'}
                        </td>

                        {/* Perfil */}
                        <td className="py-3.5 px-4 whitespace-nowrap">{getRoleBadge(user.role)}</td>

                        {/* Turmas Atribuídas */}
                        <td className="py-3.5 px-4">
                          {user.allowedTeams && user.allowedTeams.includes('*') ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-lg border border-indigo-200">
                              <CheckCircle2 className="w-3 h-3 text-indigo-600" />
                              <span>Todas as Turmas (*)</span>
                            </span>
                          ) : user.allowedTeams && user.allowedTeams.length > 0 ? (
                            <div className="flex items-center gap-1 flex-wrap">
                              {user.allowedTeams.slice(0, 2).map((tid) => {
                                const cls = classes.find((c) => c.id === tid);
                                return (
                                  <span
                                    key={tid}
                                    className="text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md"
                                  >
                                    {cls?.name ? cls.name.split('-')[0] : tid}
                                  </span>
                                );
                              })}
                              {user.allowedTeams.length > 2 && (
                                <span className="text-[10px] font-bold text-slate-400">
                                  +{user.allowedTeams.length - 2}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400 text-[11px]">—</span>
                          )}
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {isBlocked ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-100 text-rose-800 border border-rose-300">
                              <Lock className="w-3 h-3 text-rose-600" />
                              <span>Bloqueado</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Ativo</span>
                            </span>
                          )}
                        </td>

                        {/* Ações com Redefinir PIN (Master) + Bloqueio + 3 Pontinhos */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="relative inline-flex items-center gap-1.5 justify-end">
                            {/* Redefinir PIN — visível EXCLUSIVAMENTE para o Master (ADMIN) */}
                            {isCurrentUserMaster && (
                              <button
                                type="button"
                                disabled={resettingUserId === user.id}
                                onClick={() => handleResetUserPin(user)}
                                title="Gerar novo PIN de acesso (exclusivo Master)"
                                className="px-2.5 py-1.5 rounded-xl font-bold text-[11px] transition cursor-pointer flex items-center gap-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 disabled:opacity-50"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span className="hidden sm:inline">
                                  {resettingUserId === user.id ? 'Gerando...' : 'Redefinir PIN'}
                                </span>
                              </button>
                            )}

                            {/* Ação rápida de bloqueio/desbloqueio */}
                            {!isMasterAdmin && (
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(user)}
                                title={isBlocked ? 'Desbloquear Acesso' : 'Revogar/Bloquear Acesso'}
                                className={`px-2.5 py-1.5 rounded-xl font-bold text-[11px] transition cursor-pointer flex items-center gap-1 ${
                                  isBlocked
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                                    : 'bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200'
                                }`}
                              >
                                {isBlocked ? (
                                  <>
                                    <Unlock className="w-3 h-3" />
                                    <span className="hidden sm:inline">Desbloquear</span>
                                  </>
                                ) : (
                                  <>
                                    <Lock className="w-3 h-3" />
                                    <span className="hidden sm:inline">Bloquear</span>
                                  </>
                                )}
                              </button>
                            )}

                            {/* Botão 3 Pontinhos para Edição */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveMenuUserId(activeMenuUserId === user.id ? null : user.id);
                              }}
                              className={`p-1.5 rounded-xl border transition cursor-pointer flex items-center justify-center ${
                                activeMenuUserId === user.id
                                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                              }`}
                              title="Opções do cadastro (3 pontinhos)"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>

                            {/* Menu Dropdown Suspenso */}
                            {activeMenuUserId === user.id && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-0 top-full mt-1.5 w-56 bg-white rounded-2xl border border-slate-200 shadow-xl py-1.5 z-40 text-left animate-fadeIn ring-1 ring-black/5"
                              >
                                <div className="px-3 py-2 border-b border-slate-100 bg-slate-50/70 rounded-t-2xl">
                                  <p className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">
                                    Opções de Cadastro
                                  </p>
                                  <p className="text-xs font-bold text-slate-900 truncate">
                                    {user.name}
                                  </p>
                                </div>

                                {/* Opção 1: Editar Cadastro */}
                                <button
                                  type="button"
                                  onClick={() => openEditModal(user)}
                                  className="w-full px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition flex items-center gap-2.5 cursor-pointer"
                                >
                                  <div className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </div>
                                  <div className="text-left">
                                    <span className="block font-bold">Editar Cadastro</span>
                                    <span className="text-[10px] text-slate-400 font-normal">Nome, turmas, permissões</span>
                                  </div>
                                </button>

                                {/* Opção Master: Redefinir PIN */}
                                {isCurrentUserMaster && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveMenuUserId(null);
                                      handleResetUserPin(user);
                                    }}
                                    className="w-full px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 transition flex items-center gap-2.5 cursor-pointer border-t border-slate-100"
                                  >
                                    <div className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                                      <RotateCcw className="w-3.5 h-3.5" />
                                    </div>
                                    <div className="text-left">
                                      <span className="block font-bold">Redefinir PIN</span>
                                      <span className="text-[10px] text-slate-400 font-normal">
                                        {String(user.role).toUpperCase() === 'ALUNO'
                                          ? 'Novo PIN de 4 dígitos'
                                          : 'Novo PIN de 6 dígitos'}
                                      </span>
                                    </div>
                                  </button>
                                )}

                                {/* Opção 2: Copiar Credenciais */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveMenuUserId(null);
                                    handleCopyText(buildWhatsAppCredentialMessage(user), 'all');
                                    setActionFeedback(`Credenciais de ${user.name} copiadas para a área de transferência!`);
                                    setTimeout(() => setActionFeedback(null), 3500);
                                  }}
                                  className="w-full px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition flex items-center gap-2.5 cursor-pointer border-t border-slate-100"
                                >
                                  <div className="w-6 h-6 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                                    <Copy className="w-3.5 h-3.5" />
                                  </div>
                                  <div className="text-left">
                                    <span className="block font-bold">Copiar Credenciais</span>
                                    <span className="text-[10px] text-slate-400 font-normal">Login/matrícula para envio</span>
                                  </div>
                                </button>

                                {/* Opção 3: Bloquear / Desbloquear */}
                                {!isMasterAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveMenuUserId(null);
                                      handleToggleStatus(user);
                                    }}
                                    className="w-full px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition flex items-center gap-2.5 cursor-pointer border-t border-slate-100"
                                  >
                                    <div
                                      className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                                        isBlocked ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-600'
                                      }`}
                                    >
                                      {isBlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                                    </div>
                                    <div className="text-left">
                                      <span className="block font-bold">
                                        {isBlocked ? 'Desbloquear Acesso' : 'Bloquear / Revogar'}
                                      </span>
                                      <span className="text-[10px] text-slate-400 font-normal">
                                        {isBlocked ? 'Permitir login' : 'Impedir login no sistema'}
                                      </span>
                                    </div>
                                  </button>
                                )}

                                {/* Opção 4: Excluir Cadastro (Requer Credenciais do Admin) */}
                                {!isMasterAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveMenuUserId(null);
                                      setUserToDelete(user);
                                      setDeleteAdminPassword('');
                                      setDeleteError(null);
                                    }}
                                    className="w-full px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition flex items-center gap-2.5 cursor-pointer border-t border-slate-100"
                                  >
                                    <div className="w-6 h-6 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </div>
                                    <div className="text-left">
                                      <span className="block font-bold">Excluir Cadastro</span>
                                      <span className="text-[10px] text-rose-400 font-normal">Requer senha do Admin</span>
                                    </div>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TABELA 2: ORGANIZAÇÕES / ESCOLAS                                 */}
        {/* ----------------------------------------------------------------- */}
        {auditTab === 'organizations' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredOrgs.map((org) => {
              const orgClasses = classes.filter(
                (c) => c.school_id === org.id || c.school_name === org.name
              );
              return (
                <div
                  key={org.id}
                  className="p-5 rounded-2xl border border-slate-200 bg-white hover:border-amber-400 transition shadow-2xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                        <Building2 className="w-5 h-5 text-amber-600" />
                      </div>
                      <div>
                        <h4 className="font-extrabold text-sm text-slate-900 font-['Outfit']">
                          {org.name}
                        </h4>
                        <span className="text-[11px] font-mono text-slate-500">
                          {org.cnpj ? `CNPJ: ${org.cnpj}` : 'CNPJ não informado'}
                        </span>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200">
                      {orgClasses.length} Turmas
                    </span>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1 pt-1 border-t border-slate-100">
                    {org.contact_person && (
                      <p>
                        <strong>Direção / Responsável:</strong> {org.contact_person}
                      </p>
                    )}
                    {org.phone && (
                      <p>
                        <strong>Telefone:</strong> {org.phone}
                      </p>
                    )}
                    {org.email && (
                      <p>
                        <strong>E-mail:</strong> {org.email}
                      </p>
                    )}
                    {org.address && (
                      <p className="text-slate-500">
                        <MapPin className="w-3.5 h-3.5 text-amber-600 inline mr-1" />
                        {[
                          org.address.street,
                          org.address.number,
                          org.address.neighborhood,
                          org.address.city,
                          org.address.state,
                          org.address.zipCode ? `CEP: ${org.address.zipCode}` : '',
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* TABELA 3: TURMAS                                                 */}
        {/* ----------------------------------------------------------------- */}
        {auditTab === 'classes' && (
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Nome da Turma</th>
                  <th className="py-3 px-4">Organização / Escola</th>
                  <th className="py-3 px-4">Turno</th>
                  <th className="py-3 px-4">Etapa / Série</th>
                  <th className="py-3 px-4">Ano Letivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredClasses.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      Nenhuma turma encontrada.
                    </td>
                  </tr>
                ) : (
                  filteredClasses.map((cls) => (
                    <tr key={cls.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3.5 px-4 font-bold text-slate-900">{cls.name}</td>
                      <td className="py-3.5 px-4 text-slate-600 font-medium">
                        {cls.school_name || 'Escola Municipal de Tempo Integral Futuro Ativo'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                          {cls.shift}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">{cls.grade_level}</td>
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-700">
                        {cls.academic_year || 2026}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* MODAL: EDITAR CADASTRO DE USUÁRIO (ACIONADO PELOS 3 PONTINHOS)            */}
      {/* ========================================================================= */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn overflow-y-auto">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 sm:p-8 my-6 space-y-6 max-h-[92vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0 shadow-xs">
                  <Edit3 className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600">
                      Edição Administrativa de Usuário
                    </span>
                    <span className="text-[10px] font-mono font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
                      {editingUser.registration_number || 'Matrícula Pendente'}
                    </span>
                  </div>
                  <h3 className="text-xl font-extrabold text-slate-900 font-['Outfit']">
                    {editingUser.name}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                title="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveUserEdit} className="space-y-5">
              {formError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start justify-between gap-3"
                >
                  <span>{formError}</span>
                  <button
                    type="button"
                    onClick={() => setFormError(null)}
                    className="text-rose-500 hover:text-rose-700 cursor-pointer shrink-0"
                    aria-label="Fechar aviso"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. Nome Completo */}
                <div className="space-y-1 md:col-span-2">
                  <label className="text-xs font-bold text-slate-700">Nome Completo *</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Nome do usuário"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                  />
                </div>

                {/* 2. Perfil / Cargo */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Perfil / Função no Sistema *</label>
                  <select
                    value={editRole}
                    onChange={(e) => {
                      const newRole = e.target.value as UserRole;
                      setEditRole(newRole);
                      if (newRole === 'DIRETOR' || newRole === 'ADMIN') {
                        setEditAllClasses(true);
                      }
                    }}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                  >
                    <option value="ALUNO">Aluno / Estudante</option>
                    <option value="PROFESSOR">Professor(a)</option>
                    <option value="COORDENADOR">Coordenador(a)</option>
                    <option value="DIRETOR">Diretor(a)</option>
                    <option value="ADMIN">Administrador Global</option>
                  </select>
                </div>

                {/* 3. Número de Matrícula */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Número de Matrícula</label>
                  <input
                    type="text"
                    value={editRegistrationNumber}
                    onChange={(e) => setEditRegistrationNumber(e.target.value)}
                    placeholder="Ex: ATV-2026-1003"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-mono font-bold text-indigo-950 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                {/* 4. E-mail de Acesso (opcional para Aluno) */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">
                    E-mail de Acesso{' '}
                    {String(editRole || '').toUpperCase() === 'ALUNO' ? (
                      <span className="text-[10px] text-slate-400 font-normal">(Opcional)</span>
                    ) : (
                      <span className="text-rose-500">*</span>
                    )}
                  </label>
                  <input
                    type="email"
                    required={String(editRole || '').toUpperCase() !== 'ALUNO'}
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder={
                      String(editRole || '').toUpperCase() === 'ALUNO'
                        ? 'Opcional (acesso via Matrícula + PIN)'
                        : 'professor@outlook.com ou nome@escola.gov.br'
                    }
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                  />
                </div>

                {/* 5. E-mail Google Vinculado */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">
                    Conta Google Vinculada <span className="text-[10px] text-slate-400 font-normal">(Opcional)</span>
                  </label>
                  <input
                    type="email"
                    value={editGoogleEmail}
                    onChange={(e) => setEditGoogleEmail(e.target.value)}
                    placeholder="conta@gmail.com"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                  />
                </div>

                {/* 6. Organização / Escola */}
                <div className="space-y-1 md:col-span-2">
                  <label className="text-xs font-bold text-slate-700">Organização Escolar Vinculada *</label>
                  <select
                    value={editSchoolId}
                    onChange={(e) => setEditSchoolId(e.target.value)}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                  >
                    {organizations.map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name} {org.cnpj ? `(CNPJ: ${org.cnpj})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 7. Turmas Vinculadas */}
                <div className="space-y-2 md:col-span-2 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700">
                      Turmas com Acesso Permitido
                    </label>

                    <label className="inline-flex items-center gap-2 text-xs font-bold text-indigo-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editAllClasses || editRole === 'DIRETOR' || editRole === 'ADMIN'}
                        disabled={editRole === 'DIRETOR' || editRole === 'ADMIN'}
                        onChange={(e) => setEditAllClasses(e.target.checked)}
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Acesso a Todas as Turmas (*)</span>
                    </label>
                  </div>

                  {!editAllClasses && editRole !== 'DIRETOR' && editRole !== 'ADMIN' && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {turmasEditFiltered.length === 0 ? (
                        <p className="text-[11px] text-slate-400">
                          Nenhuma turma cadastrada nesta organização escolar.
                        </p>
                      ) : (
                        turmasEditFiltered.map((cls) => {
                          const isSelected = editAllowedTeams.includes(cls.id);
                          return (
                            <button
                              key={cls.id}
                              type="button"
                              onClick={() => toggleEditClassSelection(cls.id)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border ${
                                isSelected
                                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                  : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                              }`}
                            >
                              {isSelected ? <Check className="w-3.5 h-3.5" /> : null}
                              <span>{cls.name}</span>
                              <span className="text-[10px] opacity-75">({cls.shift})</span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {/* 8. Telefone */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Telefone / WhatsApp</label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="(31) 98765-4321"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                  />
                </div>

                {/* 9. Especialidade / Função */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Especialidade / Cargo</label>
                  <input
                    type="text"
                    value={editSpecialty}
                    onChange={(e) => setEditSpecialty(e.target.value)}
                    placeholder="Ex: Alfabetização, Matemática, Coordenação"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                  />
                </div>

                {/* 10. Senha de Acesso */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">
                    Senha de Acesso
                  </label>
                  <div className="relative">
                    <input
                      type={showEditPassword ? 'text' : 'password'}
                      value={editPassword}
                      onChange={(e) => setEditPassword(e.target.value)}
                      placeholder="Nova senha de acesso"
                      className="w-full text-xs px-3.5 py-2.5 pr-10 rounded-xl border border-slate-200 bg-slate-50 font-mono font-bold focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEditPassword(!showEditPassword)}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showEditPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* 11. Idade */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Idade (em anos)</label>
                  <input
                    type="number"
                    min="4"
                    max="100"
                    value={editAge}
                    onChange={(e) => setEditAge(e.target.value)}
                    placeholder="Ex: 8"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                  />
                </div>

                {/* 12. Status da Conta */}
                <div className="space-y-1 md:col-span-2">
                  <label className="text-xs font-bold text-slate-700">Status da Conta de Acesso</label>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer flex-1">
                      <input
                        type="radio"
                        name="editStatus"
                        value="active"
                        checked={editStatus === 'active'}
                        onChange={() => setEditStatus('active')}
                        className="text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="text-xs font-bold text-slate-800">Ativo (Pode fazer login)</span>
                    </label>

                    <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer flex-1">
                      <input
                        type="radio"
                        name="editStatus"
                        value="blocked"
                        checked={editStatus === 'blocked'}
                        onChange={() => setEditStatus('blocked')}
                        className="text-rose-600 focus:ring-rose-500"
                      />
                      <span className="text-xs font-bold text-slate-800">Bloqueado (Acesso revogado)</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Botões do Modal */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingUser}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{isUpdatingUser ? 'Salvando...' : 'Salvar Alterações'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ----------------------------------------------------------------- */}
      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO DE CADASTRO (COM CREDENCIAIS)    */}
      {/* ----------------------------------------------------------------- */}
      {userToDelete && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl border border-rose-200 shadow-2xl max-w-lg w-full p-6 sm:p-7 space-y-5 animate-scaleUp">
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 shadow-xs">
                  <Trash2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 font-['Outfit']">
                    Excluir Cadastro Definitivo
                  </h3>
                  <p className="text-xs text-rose-600 font-semibold">
                    Requer autenticação com credenciais do Administrador
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUserToDelete(null);
                  setDeleteAdminPassword('');
                  setDeleteError(null);
                }}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* User Target Card */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center gap-3">
              <img
                src={
                  userToDelete.avatar ||
                  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
                }
                alt={userToDelete.name}
                className="w-11 h-11 rounded-2xl object-cover shrink-0 border border-slate-300"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold text-slate-900 truncate">
                    {userToDelete.name}
                  </h4>
                  <span className="text-[9px] uppercase px-1.5 py-0.2 rounded font-bold bg-slate-200 text-slate-700">
                    {userToDelete.role}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 font-mono truncate">
                  {userToDelete.email || 'Sem e-mail · acesso por Matrícula + PIN'}
                </p>
                <div className="text-[10px] text-slate-400 flex items-center gap-2 mt-0.5">
                  <span>Matrícula: {userToDelete.registration_number || 'Sem matrícula'}</span>
                  <span>•</span>
                  <span className="truncate">{userToDelete.schoolName}</span>
                </div>
              </div>
            </div>

            {/* Aviso Importante */}
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <span>
                  Esta ação é <strong>irreversível</strong>. O acesso de <strong>{userToDelete.name}</strong> e todos os registros e matrículas vinculados serão excluídos permanentemente da base de dados.
                </span>
              </div>
            </div>

            {/* Formulário de Confirmação com Senha de Admin */}
            <form onSubmit={handleConfirmDelete} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-800">
                  Senha do Administrador Master (luiz@atiiva.com)
                </label>
                <div className="relative">
                  <Key className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type={showDeletePassword ? 'text' : 'password'}
                    autoFocus
                    required
                    value={deleteAdminPassword}
                    onChange={(e) => {
                      setDeleteAdminPassword(e.target.value);
                      if (deleteError) setDeleteError(null);
                    }}
                    placeholder="Digite sua senha de Admin (123)"
                    className="w-full text-xs pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500 font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowDeletePassword(!showDeletePassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showDeletePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[10px] text-slate-500">
                  Para fins de teste e segurança, use a senha <strong>123</strong> cadastrada para o Master Admin.
                </p>
              </div>

              {deleteError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                  <X className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>{deleteError}</span>
                </div>
              )}

              {/* Botões */}
              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setUserToDelete(null);
                    setDeleteAdminPassword('');
                    setDeleteError(null);
                  }}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isDeleting}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{isDeleting ? 'Excluindo...' : 'Confirmar Exclusão com Credenciais'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL DE CONFIRMAÇÃO DE CREDENCIAIS (WHATSAPP — EQUIPE & ALUNO)           */}
      {/* ========================================================================= */}
      {credentialsModalUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Credenciais emitidas"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-emerald-700">
                  {credentialsModalMode === 'reset'
                    ? 'PIN redefinido pelo Administrador Master'
                    : 'Cadastro concluído com sucesso'}
                </p>
                <h3 className="text-lg font-extrabold text-slate-900 font-['Outfit']">
                  {credentialsModalMode === 'reset'
                    ? 'Novo PIN Pronto para Envio'
                    : 'Credenciais Institucionais Emitidas'}
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Copie agora — por segurança, o PIN é exibido uma única vez e armazenado apenas
                  com hash criptográfico.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCredentialsModalUser(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                aria-label="Fechar modal de credenciais"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-slate-50/70">
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500">Nome</span>
                <span className="text-xs font-bold text-slate-900 text-right">
                  {credentialsModalUser.name}
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500">Perfil</span>
                <span className="text-xs font-semibold text-slate-800">
                  {credentialsModalUser.role} · {credentialsModalUser.schoolName}
                </span>
              </div>
              {String(credentialsModalUser.role).toUpperCase() !== 'ALUNO' &&
                credentialsModalUser.email && (
                  <div className="px-4 py-3 flex items-center justify-between gap-3 bg-white">
                    <span className="text-xs font-semibold text-slate-700">Login @atiiva.com</span>
                    <span className="text-sm font-black text-indigo-900 font-mono truncate max-w-[235px]">
                      {credentialsModalUser.email}
                    </span>
                  </div>
                )}
              {credentialsModalUser.contact_email && (
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-500">E-mail de Contato</span>
                  <span className="text-xs font-medium text-slate-700 font-mono truncate max-w-[220px]">
                    {credentialsModalUser.contact_email}
                  </span>
                </div>
              )}
              <div className="px-4 py-3 flex items-center justify-between gap-3 bg-white">
                <span className="text-xs font-semibold text-slate-700">Matrícula</span>
                <span className="text-sm font-black text-indigo-900 font-mono tabular-nums tracking-wide">
                  {credentialsModalUser.registration_number}
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-3 bg-white rounded-b-xl">
                <span className="text-xs font-semibold text-slate-700">
                  {String(credentialsModalUser.role).toUpperCase() === 'ALUNO'
                    ? 'PIN de Acesso (4 dígitos)'
                    : 'PIN de Acesso (6 dígitos)'}
                </span>
                <span className="text-sm font-black text-emerald-700 font-mono tabular-nums tracking-wider">
                  {credentialsModalUser.issued_credential ||
                    credentialsModalUser.temporaryPassword ||
                    '—'}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setCredentialsModalUser(null)}
                className="px-4 py-2.5 min-h-[42px] rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() =>
                  handleCopyText(
                    buildWhatsAppCredentialMessage(credentialsModalUser),
                    'modal-credentials'
                  )
                }
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer shadow-xs"
              >
                {copiedField === 'modal-credentials' ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Credenciais Copiadas!</span>
                  </>
                ) : (
                  <>
                    <MessageSquare className="w-4 h-4" />
                    <span>Copiar Credenciais</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL DE RESULTADO: CADASTRO RÁPIDO EM LOTE DE ALUNOS                     */}
      {/* ========================================================================= */}
      {bulkResultModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Matrículas e PINs gerados em lote"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-100 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-emerald-700">
                  {bulkResultModal.count} aluno(s) matriculado(s) · {bulkResultModal.class_name}
                </p>
                <h3 className="text-lg font-extrabold text-slate-900 font-['Outfit']">
                  Matrículas e PINs Gerados em Lote
                </h3>
                <p className="text-xs text-slate-500">
                  Copie a lista abaixo para entregar aos alunos ou enviar no grupo da turma. Os PINs
                  ficam visíveis apenas neste momento.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkResultModal(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                aria-label="Fechar lista de lote"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                  <tr className="text-[11px] font-bold text-slate-500">
                    <th className="py-2.5 px-4">Aluno(a)</th>
                    <th className="py-2.5 px-4">Nascimento / Idade</th>
                    <th className="py-2.5 px-4">Matrícula</th>
                    <th className="py-2.5 px-4 text-right">PIN</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {bulkResultModal.created.map((row) => (
                    <tr key={row.student.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-semibold text-slate-900">
                        {row.student.name}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 tabular-nums">
                        {formatBirthDateBR(row.birth_date)} · {row.age} anos
                      </td>
                      <td className="py-2.5 px-4 font-mono font-bold text-indigo-900 tabular-nums">
                        {row.registration_number}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-black text-emerald-700 tabular-nums">
                        {row.pin}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-4 sm:p-5 border-t border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const csvHeader = 'Nome,Nascimento,Idade,Matricula,PIN';
                  const csvRows = bulkResultModal.created.map(
                    (r) =>
                      `"${r.student.name.replace(/"/g, '""')}",${formatBirthDateBR(r.birth_date)},${r.age},${r.registration_number},${r.pin}`
                  );
                  handleCopyText([csvHeader, ...csvRows].join('\n'), 'bulk-csv');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
              >
                {copiedField === 'bulk-csv' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>CSV Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar CSV</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBulkResultModal(null)}
                  className="px-4 py-2 min-h-[40px] rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const msgLines = [
                      `*Credenciais ATIVA — Turma ${bulkResultModal.class_name}*`,
                      `Escola: ${bulkResultModal.school_name}`,
                      '',
                      ...bulkResultModal.created.map(
                        (r) => `• ${r.student.name} | Matrícula: ${r.registration_number} | PIN: ${r.pin}`
                      ),
                    ];
                    handleCopyText(msgLines.join('\n'), 'bulk-whatsapp');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer shadow-xs"
                >
                  {copiedField === 'bulk-whatsapp' ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Lista Copiada!</span>
                    </>
                  ) : (
                    <>
                      <MessageSquare className="w-4 h-4" />
                      <span>Copiar Credenciais</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
