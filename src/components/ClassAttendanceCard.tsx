import React, { useState, useEffect, useMemo } from 'react';
import {
  CalendarCheck,
  Calendar,
  Users,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ArrowRight,
  TrendingUp,
  Sparkles,
} from 'lucide-react';
import type { AttendanceRecord, ClassRoom, Student } from '../types/index.ts';
import { api } from '../services/api.ts';

type PeriodFilter = '7d' | '15d' | '30d' | 'bimestre' | 'all';

interface ClassAttendanceCardProps {
  selectedClassId: string; // 'all' or class ID
  classes: ClassRoom[];
  students: Student[];
  onNavigateToClasses: () => void;
  onNavigateToPlanner: () => void;
}

export const ClassAttendanceCard: React.FC<ClassAttendanceCardProps> = ({
  selectedClassId,
  classes,
  students,
  onNavigateToClasses,
  onNavigateToPlanner,
}) => {
  const [selectedPeriod, setSelectedPeriod] = useState<PeriodFilter>('30d');
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const activeClass = classes.find((c) => c.id === selectedClassId);

  const relevantStudents =
    selectedClassId === 'all'
      ? students
      : students.filter((s) => s.class_id === selectedClassId);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    api
      .getAttendance(selectedClassId === 'all' ? undefined : selectedClassId)
      .then((data) => {
        if (isMounted) setAttendanceRecords(data);
      })
      .catch((error) => {
        console.error('Erro ao carregar frequência:', error);
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedClassId]);

  const filteredRecords = useMemo(() => {
    if (attendanceRecords.length === 0) return [];
    if (selectedPeriod === 'all') return attendanceRecords;

    let days = 30;
    if (selectedPeriod === '7d') days = 7;
    if (selectedPeriod === '15d') days = 15;
    if (selectedPeriod === '30d') days = 30;
    if (selectedPeriod === 'bimestre') days = 60;

    const baseDate = new Date();
    const cutoff = new Date(baseDate.getTime() - days * 24 * 60 * 60 * 1000);
    const cutoffStr = cutoff.toISOString().split('T')[0];

    return attendanceRecords.filter((r) => r.date >= cutoffStr);
  }, [attendanceRecords, selectedPeriod]);

  const stats = useMemo(() => {
    if (filteredRecords.length === 0) {
      return {
        totalDays: 0,
        totalExpected: 0,
        totalPresents: 0,
        totalAbsences: 0,
        attendanceRate: 100,
        avgPresentPerDay: 0,
      };
    }

    let totalExpected = 0;
    let totalPresents = 0;

    filteredRecords.forEach((record) => {
      const classCount =
        selectedClassId === 'all'
          ? students.filter((s) => s.class_id === record.class_id).length || 5
          : relevantStudents.length;

      totalExpected += classCount;
      totalPresents += record.present_student_ids.length;
    });

    const totalAbsences = Math.max(0, totalExpected - totalPresents);
    const attendanceRate =
      totalExpected > 0 ? Math.round((totalPresents / totalExpected) * 1000) / 10 : 100;
    const avgPresentPerDay =
      filteredRecords.length > 0
        ? Math.round((totalPresents / filteredRecords.length) * 10) / 10
        : 0;

    return {
      totalDays: filteredRecords.length,
      totalExpected,
      totalPresents,
      totalAbsences,
      attendanceRate,
      avgPresentPerDay,
    };
  }, [filteredRecords, relevantStudents.length, selectedClassId, students]);

  const formatDate = (dateStr: string) => {
    try {
      const [year, month, day] = dateStr.split('-');
      return `${day}/${month}`;
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-xs space-y-6">
      {/* Header & Period Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <CalendarCheck className="w-4 h-4" />
            </div>
            <h3 className="text-lg font-extrabold text-slate-900 font-['Outfit']">
              Frequência da Turma
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-bold border border-blue-200">
              {activeClass ? activeClass.name : 'Todas as Turmas'}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Acompanhamento de assiduidade escolar e indicadores de permanência para o ODS 4.
          </p>
        </div>

        {/* Period Filter Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-2xl">
          {[
            { id: '7d' as PeriodFilter, label: '7 Dias' },
            { id: '15d' as PeriodFilter, label: '15 Dias' },
            { id: '30d' as PeriodFilter, label: '30 Dias' },
            { id: 'bimestre' as PeriodFilter, label: 'Bimestre' },
            { id: 'all' as PeriodFilter, label: 'Todo Período' },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setSelectedPeriod(btn.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                selectedPeriod === btn.id
                  ? 'bg-white text-blue-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-slate-400 space-y-2">
          <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs">Carregando dados de assiduidade...</p>
        </div>
      ) : stats.totalDays === 0 ? (
        <div className="py-10 text-center text-slate-500 bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-3">
          <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-xs font-medium">
            Nenhum registro de chamada encontrado para o período selecionado.
          </p>
          <button
            type="button"
            onClick={onNavigateToClasses}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 text-white font-bold text-xs hover:bg-blue-700 transition cursor-pointer"
          >
            <CalendarCheck className="w-4 h-4" />
            <span>Fazer Chamada de Hoje</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Main Attendance Rate Display (4 cols) */}
          <div className="lg:col-span-4 bg-gradient-to-br from-blue-50/70 via-indigo-50/40 to-slate-50 p-5 rounded-2xl border border-blue-100 flex flex-col justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Taxa de Frequência no Período
              </span>
              <div className="flex items-baseline gap-2 mt-1 mb-2">
                <span className="text-4xl sm:text-5xl font-black text-slate-900 font-['Outfit'] tracking-tight">
                  {stats.attendanceRate}%
                </span>
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                    stats.attendanceRate >= 90
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : stats.attendanceRate >= 75
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  {stats.attendanceRate >= 90
                    ? 'Excelente'
                    : stats.attendanceRate >= 75
                    ? 'Atenção'
                    : 'Alerta'}
                </span>
              </div>

              {/* Progress Bar */}
              <div className="w-full h-3 bg-slate-200/80 rounded-full overflow-hidden mb-3">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    stats.attendanceRate >= 90
                      ? 'bg-emerald-600'
                      : stats.attendanceRate >= 75
                      ? 'bg-amber-500'
                      : 'bg-rose-600'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(5, stats.attendanceRate))}%` }}
                />
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                {stats.attendanceRate >= 90 ? (
                  <>
                    <strong className="text-emerald-700">Meta ODS 4 alcançada:</strong> A turma
                    apresenta regularidade na participação das oficinas diagnósticas e atividades da matriz ATIVA.
                  </>
                ) : (
                  <>
                    <strong className="text-amber-700">Acompanhamento prioritário:</strong> Manter
                    busca ativa e reforçar a acolhida pedagógica para garantir a continuidade das etapas da ZDP.
                  </>
                )}
              </p>
            </div>

            <div className="pt-4 mt-4 border-t border-blue-200/60 flex items-center justify-between">
              <button
                type="button"
                onClick={onNavigateToClasses}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:text-blue-800 cursor-pointer"
              >
                <span>Fazer Chamada Diária</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onNavigateToPlanner}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 hover:text-amber-800 cursor-pointer"
              >
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>Planejar Aula ZDP</span>
              </button>
            </div>
          </div>

          {/* 4 Micro Metrics (3 cols) */}
          <div className="lg:col-span-3 grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-blue-600" />
                <span>Dias com Aula</span>
              </span>
              <p className="text-xl font-black text-slate-900 font-['Outfit']">
                {stats.totalDays}
              </p>
              <p className="text-[10px] text-slate-400">Chamadas registradas</p>
            </div>

            <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                <span>Presenças</span>
              </span>
              <p className="text-xl font-black text-emerald-700 font-['Outfit']">
                {stats.totalPresents}
              </p>
              <p className="text-[10px] text-slate-400">Registros positivos</p>
            </div>

            <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 text-amber-600" />
                <span>Faltas</span>
              </span>
              <p className="text-xl font-black text-amber-700 font-['Outfit']">
                {stats.totalAbsences}
              </p>
              <p className="text-[10px] text-slate-400">Ausências no ciclo</p>
            </div>

            <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                <Users className="w-3 h-3 text-indigo-600" />
                <span>Média / Dia</span>
              </span>
              <p className="text-xl font-black text-indigo-700 font-['Outfit']">
                {stats.avgPresentPerDay}
              </p>
              <p className="text-[10px] text-slate-400">Alunos por aula</p>
            </div>
          </div>

          {/* Recent History Timeline (5 cols) */}
          <div className="lg:col-span-5 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-blue-600" />
                <span>Histórico Recente de Presenças</span>
              </span>
              <span className="text-[11px] text-slate-400 normal-case">
                Últimos {Math.min(5, filteredRecords.length)} dias
              </span>
            </div>

            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {filteredRecords.slice(0, 5).map((record) => {
                const totalInClass =
                  selectedClassId === 'all'
                    ? students.filter((s) => s.class_id === record.class_id).length || 5
                    : relevantStudents.length;
                const presents = record.present_student_ids.length;
                const dayPercent = totalInClass > 0 ? Math.round((presents / totalInClass) * 100) : 100;
                const recordClass = classes.find((c) => c.id === record.class_id);

                return (
                  <div
                    key={record.id}
                    className="p-2.5 rounded-xl border border-slate-200 hover:border-slate-300 bg-slate-50/60 transition flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-11 h-9 rounded-lg bg-white border border-slate-200 flex flex-col items-center justify-center shrink-0 font-bold text-slate-800 leading-tight">
                        <span className="text-[11px]">{formatDate(record.date)}</span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900 truncate">
                            {presents} de {totalInClass} presentes
                          </span>
                          {selectedClassId === 'all' && recordClass && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-200/80 text-slate-600 shrink-0">
                              {recordClass.name}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">
                          {record.notes || 'Registro regular de presença.'}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 flex items-center gap-2">
                      <span
                        className={`font-bold px-2 py-0.5 rounded-md text-[11px] ${
                          dayPercent === 100
                            ? 'bg-emerald-100 text-emerald-800'
                            : dayPercent >= 80
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {dayPercent}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
