import type { LessonPlan } from '../types/index.ts';
import {
  clearCachedGoogleAccessToken,
  getCachedGoogleAccessToken,
  requestGoogleSheetsAccessToken,
} from './firebaseAuth.ts';

export interface GoogleSpreadsheetResult {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
}

/**
 * Obtém o token de acesso para Google Sheets sob demanda (autorização incremental),
 * reutilizando o token em memória caso o usuário já tenha concedido permissão nesta sessão.
 */
export async function authorizeGoogleSheetsAccess(loginHint?: string): Promise<string> {
  const cachedToken = getCachedGoogleAccessToken();
  if (cachedToken) {
    return cachedToken;
  }
  return requestGoogleSheetsAccessToken(loginHint);
}

/**
 * Cria e exporta um Plano de Aula completo da Metodologia ATIVA diretamente para o Google Sheets,
 * estruturado com os 4 momentos, rastreamento de tempo de até 90 min e competências BNCC/ZDP.
 */
export async function exportLessonPlanToGoogleSheets(
  plan: LessonPlan,
  accessToken?: string,
  loginHint?: string
): Promise<GoogleSpreadsheetResult> {
  let token = accessToken || (await authorizeGoogleSheetsAccess(loginHint));

  const createSpreadsheet = (bearerToken: string) =>
    fetch('https://sheets.googleapis.com/v4/spreadsheets', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bearerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        properties: {
          title: `Plano de Aula ATIVA - ${plan.title} (${plan.date})`,
        },
      }),
    });

  // 1. Criar a nova Planilha no Google Drive do usuário
  let createRes = await createSpreadsheet(token);

  // Se o token em cache expirou ou perdeu permissão, solicita nova autorização incremental sob demanda
  if ((createRes.status === 401 || createRes.status === 403) && !accessToken) {
    clearCachedGoogleAccessToken();
    token = await requestGoogleSheetsAccessToken(loginHint);
    createRes = await createSpreadsheet(token);
  }

  if (!createRes.ok) {
    const errData = await createRes.json().catch(() => ({}));
    throw new Error(
      errData.error?.message ||
        'Não foi possível criar a planilha no Google Sheets. Verifique as permissões da conta Google.'
    );
  }

  const sheetData = await createRes.json();
  const spreadsheetId = sheetData.spreadsheetId;
  const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  // 2. Montar as linhas de dados formatadas
  const values: (string | number)[][] = [
    ['PLATAFORMA EDUCACIONAL ATIVA - PLANO DE AULA DA SEMANA', '', '', ''],
    ['Fundamentado na Teoria Histórico-Cultural de Lev Vygotsky, BNCC e ODS 4 da ONU', '', '', ''],
    ['', '', '', ''],
    ['DADOS GERAIS DA AULA', '', '', ''],
    ['Título da Aula:', plan.title, 'Data da Aplicação:', plan.date],
    ['Turma:', plan.class_name, 'Semana de Referência:', plan.week_range || 'Semana Vigente'],
    ['Professor Responsável:', plan.teacher_name || 'Docente ATIVA', 'Trilha Principal:', plan.primary_track],
    [
      'Tempo Total Alocado:',
      `${plan.total_duration_minutes} minutos (Máx. 90 minutos / 01:30h)`,
      'Status de Tempo:',
      plan.total_duration_minutes <= 90 ? 'VÁLIDO (Dentro do Limite)' : 'EXCEDIDO',
    ],
    ['Competências Trabalhadas:', plan.target_skills.join(', '), 'Alunos Foco:', plan.target_student_names.join(', ')],
    ['', '', '', ''],
    ['ESTRUTURA DOS 4 MOMENTOS DA AULA ATIVA (MÁXIMO 90 MINUTOS)', '', '', ''],
    ['Momento', 'Duração', 'Atividade & Competência', 'Descrição & Orientações Pedagógicas'],
    [
      'Momento 1: Preparação',
      `${plan.moments.moment1.duration_minutes} min`,
      plan.moments.moment1.activity_name,
      plan.moments.moment1.description +
        (plan.moments.moment1.materials ? ` | Materiais: ${Array.isArray(plan.moments.moment1.materials) ? plan.moments.moment1.materials.join(', ') : plan.moments.moment1.materials}` : ''),
    ],
    [
      'Momento 2: Acolhimento e Engajamento',
      `${plan.moments.moment2.duration_minutes} min`,
      `${plan.moments.moment2.activity_name} ${plan.moments.moment2.skill_code ? `(${plan.moments.moment2.skill_code})` : ''}`,
      plan.moments.moment2.description +
        (plan.moments.moment2.track === 'Habilidades para a Vida' ? ' [Foco: Habilidades para a Vida]' : ' [Integração e Desafio Disparador]'),
    ],
    [
      'Momento 3: Laboratório Prático & Concreto',
      `${plan.moments.moment3.duration_minutes} min`,
      `${plan.moments.moment3.activity_name} (${plan.moments.moment3.skill_code || 'ZDP Focal'})`,
      plan.moments.moment3.description +
        (plan.moments.moment3.scaffolding ? ` | Apoio: ${plan.moments.moment3.scaffolding}` : '') +
        (plan.moments.moment3.challenge ? ` | Desafio: ${plan.moments.moment3.challenge}` : ''),
    ],
    [
      'Momento 4: Revisão e Sistematização Coletiva',
      `${plan.moments.moment4.duration_minutes} min`,
      plan.moments.moment4.activity_name,
      plan.moments.moment4.description,
    ],
    ['', '', '', ''],
    ['DIFERENCIAÇÃO PEDAGÓGICA (ZDP)', '', '', ''],
    [
      'Estratégia de Apoio (Scaffolding):',
      plan.moments.moment3.scaffolding ||
        'Fornecer pistas visuais escalonadas e organizar duplas heterogêneas de cooperação.',
      '',
      '',
    ],
    [
      'Estratégia de Desafio Ampliado:',
      plan.moments.moment3.challenge ||
        'Propor criação de uma variação do problema para testar hipóteses com colegas.',
      '',
      '',
    ],
    ['', '', '', ''],
    ['Observações Gerais:', plan.general_notes || 'Plano gerado pelo Planejador ZDP da Plataforma ATIVA.', '', ''],
    ['Data de Exportação:', new Date().toLocaleString('pt-BR'), 'Sincronizado:', 'Sim (Google Sheets API)'],
  ];

  // 3. Inserir dados na planilha via Google Sheets API (values.update)
  const updateRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/A1:D${values.length}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        range: `A1:D${values.length}`,
        majorDimension: 'ROWS',
        values,
      }),
    }
  );

  if (!updateRes.ok) {
    const errData = await updateRes.json().catch(() => ({}));
    throw new Error(
      errData.error?.message ||
        'A planilha foi criada, mas não foi possível preencher os dados no Google Sheets.'
    );
  }

  return {
    spreadsheetId,
    spreadsheetUrl,
    title: `Plano de Aula ATIVA - ${plan.title}`,
  };
}
