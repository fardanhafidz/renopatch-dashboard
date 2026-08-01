'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase, checkAndSeedMockData, AlarmLog } from '@/lib/supabase';
import ThemeToggle from '@/components/ThemeToggle';
import Sidebar from '@/components/Sidebar';
import MqttSimulatorModal from '@/components/MqttSimulatorModal';
import { 
  Users, 
  Search, 
  RefreshCw, 
  LogOut, 
  Clock, 
  Radio, 
  Bell, 
  FileText, 
  Eye, 
  Edit, 
  AlertTriangle, 
  AlertCircle, 
  ShieldCheck, 
  CheckCircle2, 
  X 
} from 'lucide-react';

export default function AlarmLogsPage() {
  const router = useRouter();
  const [operatorName, setOperatorName] = useState('Dr. Renopatch');
  
  // Alarm states
  const [alarmLogs, setAlarmLogs] = useState<AlarmLog[]>([]);
  const [alarmSearchQuery, setAlarmSearchQuery] = useState('');
  const [alarmRiskFilter, setAlarmRiskFilter] = useState<'ALL' | 'High' | 'Moderate' | 'Low'>('ALL');
  const [alarmStatusFilter, setAlarmStatusFilter] = useState<'ALL' | 'handled' | 'unhandled'>('ALL');
  const [loading, setLoading] = useState(true);

  // Modals
  const [selectedAlarmForView, setSelectedAlarmForView] = useState<AlarmLog | null>(null);
  const [selectedAlarmForEdit, setSelectedAlarmForEdit] = useState<AlarmLog | null>(null);
  const [editHandlingNotes, setEditHandlingNotes] = useState('');
  const [editIsHandled, setEditIsHandled] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const isAuth = sessionStorage.getItem('nakes_authenticated');
      if (!isAuth) {
        router.push('/');
        return;
      }
      const savedUser = sessionStorage.getItem('nakes_username');
      if (savedUser) setOperatorName(savedUser);
    }
    fetchAlarmLogs();
  }, []);

  const fetchAlarmLogs = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('alarm_logs')
        .select('*')
        .order('event_time', { ascending: false });

      if (!error && data && data.length > 0) {
        setAlarmLogs(data as AlarmLog[]);
      } else {
        checkAndSeedMockData();
        if (typeof window !== 'undefined') {
          const storedAlarms: AlarmLog[] = JSON.parse(localStorage.getItem('renopatch_alarm_logs') || '[]');
          storedAlarms.sort((a, b) => new Date(b.event_time).getTime() - new Date(a.event_time).getTime());
          setAlarmLogs(storedAlarms);
        }
      }
    } catch (err) {
      checkAndSeedMockData();
      if (typeof window !== 'undefined') {
        const storedAlarms: AlarmLog[] = JSON.parse(localStorage.getItem('renopatch_alarm_logs') || '[]');
        storedAlarms.sort((a, b) => new Date(b.event_time).getTime() - new Date(a.event_time).getTime());
        setAlarmLogs(storedAlarms);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSaveAlarmStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAlarmForEdit) return;

    const handledBy = editIsHandled ? (selectedAlarmForEdit.handled_by || operatorName) : undefined;
    const handledAt = editIsHandled ? (selectedAlarmForEdit.handled_at || new Date().toISOString()) : undefined;
    const notesContent = editHandlingNotes.trim() ? editHandlingNotes.trim() : selectedAlarmForEdit.notes;

    try {
      await supabase
        .from('alarm_logs')
        .update({
          is_handled: editIsHandled,
          handled_by: handledBy,
          handled_at: handledAt,
          notes: notesContent
        })
        .eq('id', selectedAlarmForEdit.id);
    } catch (err) {
      console.warn('Real Supabase update fallback to local storage');
    }

    if (typeof window !== 'undefined') {
      const storedAlarms: AlarmLog[] = JSON.parse(localStorage.getItem('renopatch_alarm_logs') || '[]');
      const updated = storedAlarms.map(alm => {
        if (alm.id === selectedAlarmForEdit.id) {
          return {
            ...alm,
            is_handled: editIsHandled,
            handled_by: handledBy,
            handled_at: handledAt,
            notes: notesContent
          };
        }
        return alm;
      });

      localStorage.setItem('renopatch_alarm_logs', JSON.stringify(updated));
      setAlarmLogs(updated);
    }

    fetchAlarmLogs();
    setSelectedAlarmForEdit(null);
  };

  const handleLogout = () => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('nakes_authenticated');
      sessionStorage.removeItem('nakes_username');
    }
    router.push('/');
  };

  // Filtered Alarm Logs
  const filteredAlarms = alarmLogs.filter(alm => {
    const query = alarmSearchQuery.toLowerCase().trim();
    if (query !== '') {
      const matchName = alm.patient_name.toLowerCase().includes(query);
      const matchId = alm.patient_id.toLowerCase().includes(query);
      const matchReason = alm.trigger_reason.toLowerCase().includes(query);
      if (!matchName && !matchId && !matchReason) return false;
    }

    if (alarmRiskFilter !== 'ALL' && alm.risk_level !== alarmRiskFilter) return false;
    if (alarmStatusFilter === 'handled' && !alm.is_handled) return false;
    if (alarmStatusFilter === 'unhandled' && alm.is_handled) return false;

    return true;
  });

  const unhandledCount = alarmLogs.filter(a => !a.is_handled).length;
  const handledCount = alarmLogs.filter(a => a.is_handled).length;
  const highRiskCount = alarmLogs.filter(a => a.risk_level === 'High').length;

  const [showMqttSimulator, setShowMqttSimulator] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gradient-to-tr dark:from-[#060814] dark:via-[#090D16] dark:to-[#121A2E] text-slate-800 dark:text-white transition-colors duration-250 font-sans flex flex-col md:flex-row">
      
      {/* Sidebar Component */}
      <Sidebar onOpenMqttSimulator={() => setShowMqttSimulator(true)} />

      <MqttSimulatorModal
        isOpen={showMqttSimulator}
        onClose={() => setShowMqttSimulator(false)}
        onPublished={fetchAlarmLogs}
      />

      {/* Main Content View */}
      <main className="flex-1 py-8 px-4 sm:px-6 lg:px-8 overflow-y-auto">
        
        {/* Top Bar Banner */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 pb-4 border-b border-slate-200 dark:border-[#1E293B] gap-4">
          <div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              Log Alarm Pasien Terintegrasi
              <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-rose-500/10 text-rose-500 border border-rose-500/30">Halaman Khusus Alarm</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold mt-0.5">
              Pemantauan terpadu seluruh peringatan & alarm risiko klinis pasien
            </p>
          </div>

          <button
            onClick={fetchAlarmLogs}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 transition cursor-pointer"
            title="Refresh Data Log Alarm"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh Log</span>
          </button>
        </div>

        {/* Metric Counters Glances (3 Cards) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-8">
          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 block">Total Alarm Recorded</span>
            <strong className="text-2xl font-black text-slate-900 dark:text-white block mt-1">{alarmLogs.length} Record Log</strong>
          </div>

          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 block">Belum Tertangani</span>
            <strong className="text-2xl font-black text-rose-500 block mt-1 flex items-center gap-2">
              {unhandledCount} Alarm
              {unhandledCount > 0 && <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-ping"></span>}
            </strong>
          </div>

          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 block">Sudah Tertangani</span>
            <strong className="text-2xl font-black text-emerald-600 dark:text-emerald-400 block mt-1">
              {handledCount} Alarm
            </strong>
          </div>
        </div>

        {/* ALARMS TABLE WORKSPACE */}
        <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          
          {/* Controls & Filters */}
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Daftar Peringatan & Log Alarm</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Total {filteredAlarms.length} alarm sesuai filter</p>
            </div>

            <div className="flex items-center gap-3 w-full md:w-auto flex-wrap md:flex-nowrap">
              {/* 1. Filter Nama Pasien / ID */}
              <div className="relative flex-1 md:w-64">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter nama pasien / ID / pemicu..."
                  value={alarmSearchQuery}
                  onChange={(e) => setAlarmSearchQuery(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#0d131f] border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 transition"
                />
              </div>

              {/* 2. Filter Risk Selector */}
              <select
                value={alarmRiskFilter}
                onChange={(e) => setAlarmRiskFilter(e.target.value as any)}
                className="bg-slate-50 dark:bg-[#0d131f] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="ALL">Semua Risiko</option>
                <option value="High">🔴 High Risk</option>
                <option value="Moderate">🟡 Moderate Risk</option>
                <option value="Low">🟢 Low Risk</option>
              </select>

              {/* 3. Filter Status Handler Selector */}
              <select
                value={alarmStatusFilter}
                onChange={(e) => setAlarmStatusFilter(e.target.value as any)}
                className="bg-slate-50 dark:bg-[#0d131f] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="ALL">Semua Status</option>
                <option value="unhandled">🔴 Belum Tertangani</option>
                <option value="handled">🟢 Sudah Tertangani</option>
              </select>
            </div>
          </div>

          {/* Alarm Logs Table */}
          <div className="overflow-x-auto">
            {filteredAlarms.length > 0 ? (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-extrabold uppercase tracking-wider bg-slate-50/60 dark:bg-slate-900/50 rounded-t-xl">
                    <th className="py-3.5 px-3 rounded-l-xl text-center w-14">Risiko</th>
                    <th className="py-3.5 px-3">Nama Pasien</th>
                    <th className="py-3.5 px-3">Pemicu Alarm</th>
                    <th className="py-3.5 px-3">Waktu Kejadian</th>
                    <th className="py-3.5 px-3">Status</th>
                    <th className="py-3.5 px-3 text-center rounded-r-xl w-24">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-850 text-xs">
                  {filteredAlarms.map((alm) => {
                    let riskIcon = <ShieldCheck className="h-4 w-4 text-emerald-500" />;
                    if (alm.risk_level === 'High') {
                      riskIcon = <AlertTriangle className="h-4 w-4 text-rose-500 animate-pulse" />;
                    } else if (alm.risk_level === 'Moderate') {
                      riskIcon = <AlertCircle className="h-4 w-4 text-amber-500" />;
                    }

                    const formattedTime = new Date(alm.event_time).toLocaleString('id-ID', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit'
                    });

                    return (
                      <tr key={alm.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-850/50 transition">
                        <td className="py-3.5 px-3 text-center">
                          <div className="inline-flex items-center justify-center p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                            {riskIcon}
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="font-bold text-slate-900 dark:text-white">{alm.patient_name}</div>
                          <div className="text-[10px] text-indigo-500 font-semibold">{alm.patient_id}</div>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="font-semibold text-slate-700 dark:text-slate-200">{alm.trigger_reason}</div>
                          {alm.takri_score !== undefined && (
                            <span className="text-[10px] text-slate-400">Skor TAKRI: <strong>{alm.takri_score}</strong></span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-slate-500 dark:text-slate-400 font-medium text-[11px]">
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3 text-slate-400" />
                            {formattedTime}
                          </span>
                        </td>
                        <td className="py-3.5 px-3">
                          {alm.is_handled ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              <CheckCircle2 className="h-3 w-3" />
                              Sudah Tertangani
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 animate-pulse">
                              <Clock className="h-3 w-3" />
                              Belum Tertangani
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => setSelectedAlarmForView(alm)}
                              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-600 hover:text-white dark:hover:bg-blue-600 text-slate-600 dark:text-slate-300 transition cursor-pointer shadow-sm"
                              title="Lihat Rincian Alarm"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => {
                                setSelectedAlarmForEdit(alm);
                                setEditIsHandled(alm.is_handled);
                                setEditHandlingNotes(alm.notes || '');
                              }}
                              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-amber-600 hover:text-white dark:hover:bg-amber-600 text-slate-600 dark:text-slate-300 transition cursor-pointer shadow-sm"
                              title="Edit Status Penanganan"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="text-center py-16">
                <Bell className="h-10 w-10 text-slate-400 mx-auto mb-3" />
                <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">Tidak Ada Log Alarm</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto mt-1">
                  Tidak ditemukan catatan alarm yang sesuai dengan kriteria filter Anda.
                </p>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Modal 1: View Detail Alarm */}
      {selectedAlarmForView && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0d131f] border border-slate-200 dark:border-slate-800 w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Bell className="h-5 w-5 text-indigo-500" />
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Rincian Log Alarm</h3>
              </div>
              <button
                onClick={() => setSelectedAlarmForView(null)}
                className="p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-slate-50 dark:bg-[#111827] p-3 rounded-xl space-y-1">
                <div className="text-slate-400 text-[10px] font-bold uppercase">Nama Pasien:</div>
                <div className="text-slate-900 dark:text-white font-black text-sm">{selectedAlarmForView.patient_name} ({selectedAlarmForView.patient_id})</div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50 dark:bg-[#111827] p-3 rounded-xl">
                  <div className="text-slate-400 text-[10px] font-bold uppercase">Tingkat Risiko:</div>
                  <div className={`font-black mt-1 ${
                    selectedAlarmForView.risk_level === 'High' ? 'text-rose-500' : selectedAlarmForView.risk_level === 'Moderate' ? 'text-amber-500' : 'text-emerald-500'
                  }`}>
                    {selectedAlarmForView.risk_level} Risk
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-[#111827] p-3 rounded-xl">
                  <div className="text-slate-400 text-[10px] font-bold uppercase">Status Penanganan:</div>
                  <div className={`font-black mt-1 ${selectedAlarmForView.is_handled ? 'text-emerald-500' : 'text-rose-500'}`}>
                    {selectedAlarmForView.is_handled ? 'Sudah Tertangani' : 'Belum Tertangani'}
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-[#111827] p-3 rounded-xl space-y-1">
                <div className="text-slate-400 text-[10px] font-bold uppercase">Pemicu Alarm:</div>
                <div className="text-slate-800 dark:text-slate-200 font-semibold">{selectedAlarmForView.trigger_reason}</div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-slate-50 dark:bg-[#111827] p-2 rounded-xl">
                  <span className="text-[9px] text-slate-400 block font-bold">Heart Rate</span>
                  <span className="font-extrabold text-slate-900 dark:text-white">{selectedAlarmForView.heart_rate ?? '—'} bpm</span>
                </div>
                <div className="bg-slate-50 dark:bg-[#111827] p-2 rounded-xl">
                  <span className="text-[9px] text-slate-400 block font-bold">SpO₂</span>
                  <span className="font-extrabold text-slate-900 dark:text-white">{selectedAlarmForView.spo2 ?? '—'} %</span>
                </div>
                <div className="bg-slate-50 dark:bg-[#111827] p-2 rounded-xl">
                  <span className="text-[9px] text-slate-400 block font-bold">Hidrasi GSR</span>
                  <span className="font-extrabold text-slate-900 dark:text-white">{selectedAlarmForView.gsr_value ?? '—'} %</span>
                </div>
              </div>

              {selectedAlarmForView.is_handled && (
                <div className="bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-xl space-y-1 text-emerald-600 dark:text-emerald-400">
                  <div className="text-[10px] font-bold uppercase">Catatan Penanganan ({selectedAlarmForView.handled_by || 'Dr. Renopatch'}):</div>
                  <div className="text-xs font-semibold">{selectedAlarmForView.notes || 'Tidak ada catatan khusus.'}</div>
                </div>
              )}
            </div>

            <div className="pt-2">
              <button
                onClick={() => setSelectedAlarmForView(null)}
                className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 transition cursor-pointer"
              >
                Tutup Rincian
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Edit Status Penanganan Alarm */}
      {selectedAlarmForEdit && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveAlarmStatus} className="bg-white dark:bg-[#0d131f] border border-slate-200 dark:border-slate-800 w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Edit className="h-5 w-5 text-amber-500" />
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Edit Status Penanganan Alarm</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAlarmForEdit(null)}
                className="p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="bg-slate-50 dark:bg-[#111827] p-3 rounded-xl">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Pasien:</span>
                <strong className="text-slate-900 dark:text-white text-sm">{selectedAlarmForEdit.patient_name} ({selectedAlarmForEdit.patient_id})</strong>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{selectedAlarmForEdit.trigger_reason}</p>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">Ubah Status Penanganan:</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setEditIsHandled(false)}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                      !editIsHandled 
                        ? 'bg-rose-500/20 border-rose-500 text-rose-500' 
                        : 'bg-slate-50 dark:bg-[#111827] border-slate-200 dark:border-slate-800 text-slate-400'
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                    Belum Tertangani
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditIsHandled(true)}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                      editIsHandled 
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-500' 
                        : 'bg-slate-50 dark:bg-[#111827] border-slate-200 dark:border-slate-800 text-slate-400'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Sudah Tertangani
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">Catatan Tindakan Medis / Catatan Dokter:</label>
                <textarea
                  rows={3}
                  value={editHandlingNotes}
                  onChange={(e) => setEditHandlingNotes(e.target.value)}
                  placeholder="Contoh: Pasien telah diberikan rehidrasi oral 500ml dan dalam pemantauan..."
                  className="w-full bg-slate-50 dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-amber-500 transition"
                ></textarea>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedAlarmForEdit(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-amber-600 text-white font-bold text-xs hover:bg-amber-700 transition cursor-pointer shadow-md shadow-amber-600/20"
              >
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
