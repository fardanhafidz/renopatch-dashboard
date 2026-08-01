'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase, checkAndSeedMockData, AlarmLog } from '@/lib/supabase';
import { mqttService, MqttMessageEvent, DEFAULT_MQTT_BROKER } from '@/lib/mqttService';
import ThemeToggle from '@/components/ThemeToggle';
import Sidebar from '@/components/Sidebar';
import MqttSimulatorModal from '@/components/MqttSimulatorModal';
import { 
  Users, 
  Search, 
  RefreshCw, 
  Plus, 
  UserPlus, 
  Activity, 
  MapPin, 
  AlertTriangle,
  UserCheck,
  CheckCircle,
  CheckCircle2,
  HelpCircle,
  ChevronRight,
  LogOut,
  Clock,
  Heart,
  Wifi,
  WifiOff,
  Radio,
  Sliders,
  Send,
  SlidersHorizontal,
  X,
  Bell,
  FileText,
  Database,
  Eye,
  Edit,
  AlertCircle,
  ShieldCheck,
  Filter
} from 'lucide-react';
import Link from 'next/link';

interface Patient {
  id: string;
  full_name: string;
  age: number | null;
  gender: string;
  location: string;
  is_online: boolean;
  latest_log?: {
    heart_rate: number;
    spo2: number;
    gsr_value: number;
    takri_score: number;
    risk_category: string;
    recorded_at: string;
  };
}

export default function GlobalDashboardPage() {
  const router = useRouter();
  
  // Auth & clinician states
  const [operatorName, setOperatorName] = useState('Dr. Renopatch');
  const [currentTime, setCurrentTime] = useState('');

  // Navigation Tab State: 'patients' | 'alarms'
  const [activeTab, setActiveTab] = useState<'patients' | 'alarms'>('patients');

  // Alarm Logs states
  const [alarmLogs, setAlarmLogs] = useState<AlarmLog[]>([]);
  const [alarmSearchQuery, setAlarmSearchQuery] = useState('');
  const [alarmRiskFilter, setAlarmRiskFilter] = useState<'ALL' | 'High' | 'Moderate' | 'Low'>('ALL');
  const [alarmStatusFilter, setAlarmStatusFilter] = useState<'ALL' | 'handled' | 'unhandled'>('ALL');

  // Modal View & Edit Alarm states
  const [selectedAlarmForView, setSelectedAlarmForView] = useState<AlarmLog | null>(null);
  const [selectedAlarmForEdit, setSelectedAlarmForEdit] = useState<AlarmLog | null>(null);
  const [editHandlingNotes, setEditHandlingNotes] = useState('');
  const [editIsHandled, setEditIsHandled] = useState(false);

  // Patient states
  const [patients, setPatients] = useState<Patient[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  // Compact Filter Popover Modal States
  const [showFilterWindow, setShowFilterWindow] = useState(false);
  const [filterRisk, setFilterRisk] = useState('All'); // 'All' | 'High' | 'Moderate' | 'Low'
  const [filterStatus, setFilterStatus] = useState('All'); // 'All' | 'Online' | 'Offline'
  const [filterGender, setFilterGender] = useState('All'); // 'All' | 'Laki-laki' | 'Perempuan'
  const [filterLocation, setFilterLocation] = useState('All'); // 'All' | location string
  const [lastFetchTime, setLastFetchTime] = useState<number | null>(null);
  const [relativeUpdatedText, setRelativeUpdatedText] = useState('Baru saja');

  // Relative time ticker interval
  useEffect(() => {
    const updateRelativeTime = () => {
      if (!lastFetchTime) {
        setRelativeUpdatedText('Baru saja');
        return;
      }
      const elapsedSec = Math.floor((Date.now() - lastFetchTime) / 1000);
      if (elapsedSec < 4) {
        setRelativeUpdatedText('Baru saja');
      } else if (elapsedSec < 60) {
        setRelativeUpdatedText(`${elapsedSec} dtk lalu`);
      } else {
        const elapsedMin = Math.floor(elapsedSec / 60);
        setRelativeUpdatedText(`${elapsedMin} mnt lalu`);
      }
    };

    updateRelativeTime();
    const interval = setInterval(updateRelativeTime, 1000);
    return () => clearInterval(interval);
  }, [lastFetchTime]);

  // Add Patient Modal state
  const [showAddPatientModal, setShowAddPatientModal] = useState(false);
  const [newPatient, setNewPatient] = useState({
    fullName: '',
    age: '',
    gender: 'Laki-laki',
    location: ''
  });
  const [addLoading, setAddLoading] = useState(false);

  // MQTT States
  const [mqttConnected, setMqttConnected] = useState(false);
  const [mqttError, setMqttError] = useState('');
  const [customBrokerUrl, setCustomBrokerUrl] = useState(DEFAULT_MQTT_BROKER);
  const [mqttLogHistory, setMqttLogHistory] = useState<MqttMessageEvent[]>([]);
  const [showMqttSimulator, setShowMqttSimulator] = useState(false);

  // Simulator telemetry states
  const [selectedPatientForSim, setSelectedPatientForSim] = useState('P001');
  const [simData, setSimData] = useState({
    heart_rate: 78,
    spo2: 98,
    skin_temp: 36.6,
    env_temp: 31.0,
    env_humidity: 50,
    gsr_value: 65,
    activity_level: 'Medium',
    battery_level: 90
  });

  // Authentication check & clock
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const auth = sessionStorage.getItem('nakes_authenticated');
      if (auth !== 'true') {
        router.push('/');
        return;
      }
      const savedUser = sessionStorage.getItem('nakes_username');
      if (savedUser) setOperatorName(savedUser);
    }

    setCurrentTime(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    const timer = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    }, 1000);

    return () => clearInterval(timer);
  }, [router]);

  // Connect MQTT Client on Mount
  useEffect(() => {
    mqttService.connect();

    const unsubState = mqttService.onConnectionState((connected, err) => {
      setMqttConnected(connected);
      if (err) setMqttError(err);
      else setMqttError('');
    });

    const unsubMsg = mqttService.onMessage((msgEvent) => {
      setMqttLogHistory((prev) => [msgEvent, ...prev.slice(0, 19)]);
      // Auto refresh table when telemetry received
      fetchPatientsAndLogs();
    });

    return () => {
      unsubState();
      unsubMsg();
    };
  }, []);

  // Fetch Patients & Telemetry from Supabase
  const fetchPatientsAndLogs = async () => {
    try {
      const { data: pList, error: pError } = await supabase
        .from('patients')
        .select('*');

      if (pError || !pList || pList.length === 0) {
        // Fallback to local storage if real Supabase returned no tables/data yet
        checkAndSeedMockData();
      }

      const activeList = (pList && pList.length > 0) 
        ? pList 
        : (typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('renopatch_patients') || '[]') : []);

      const pWithLogs: Patient[] = await Promise.all(
        activeList.map(async (pat: any) => {
          let latestLogRecord = undefined;
          try {
            const { data: logs } = await supabase
              .from('telemetry_logs')
              .select('heart_rate, spo2, gsr_value, takri_score, risk_category, recorded_at')
              .eq('patient_id', pat.id)
              .order('recorded_at', { ascending: false })
              .limit(1);

            if (logs && logs.length > 0) {
              latestLogRecord = logs[0];
            } else if (typeof window !== 'undefined') {
              const localLogs = JSON.parse(localStorage.getItem('renopatch_telemetry_logs') || '[]');
              const match = localLogs
                .filter((l: any) => l.patient_id === pat.id)
                .sort((a: any, b: any) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime());
              if (match.length > 0) latestLogRecord = match[0];
            }
          } catch (e) {
            console.warn('Fallback to local log for patient:', pat.id);
          }

          return {
            id: pat.id,
            full_name: pat.full_name,
            age: pat.age,
            gender: pat.gender,
            location: pat.location,
            is_online: pat.is_online,
            latest_log: latestLogRecord,
          };
        })
      );

      setPatients(pWithLogs);
      setLastFetchTime(Date.now());
    } catch (e) {
      console.warn('Clinician data fetch notice (using mock fallback):', e);
      checkAndSeedMockData();
    } finally {
      setLoading(false);
    }
  };

  // Fetch Alarm Logs
  const fetchAlarmLogs = () => {
    checkAndSeedMockData();
    if (typeof window !== 'undefined') {
      const storedAlarms: AlarmLog[] = JSON.parse(localStorage.getItem('renopatch_alarm_logs') || '[]');
      // Sort by event time descending
      storedAlarms.sort((a, b) => new Date(b.event_time).getTime() - new Date(a.event_time).getTime());
      setAlarmLogs(storedAlarms);
    }
  };

  // Save updated alarm status
  const handleSaveAlarmStatus = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAlarmForEdit) return;

    if (typeof window !== 'undefined') {
      const storedAlarms: AlarmLog[] = JSON.parse(localStorage.getItem('renopatch_alarm_logs') || '[]');
      const updated = storedAlarms.map(alm => {
        if (alm.id === selectedAlarmForEdit.id) {
          return {
            ...alm,
            is_handled: editIsHandled,
            handled_by: editIsHandled ? (alm.handled_by || operatorName) : undefined,
            handled_at: editIsHandled ? (alm.handled_at || new Date().toISOString()) : undefined,
            notes: editHandlingNotes.trim() ? editHandlingNotes.trim() : alm.notes
          };
        }
        return alm;
      });

      localStorage.setItem('renopatch_alarm_logs', JSON.stringify(updated));
      setAlarmLogs(updated);
      setSelectedAlarmForEdit(null);
    }
  };

  useEffect(() => {
    checkAndSeedMockData();
    fetchPatientsAndLogs();
    fetchAlarmLogs();

    const patientSub = supabase.channel('dashboard_realtime_channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'patients' }, () => {
        fetchPatientsAndLogs();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'telemetry_logs' }, () => {
        fetchPatientsAndLogs();
      })
      .subscribe();

    return () => {
      patientSub.unsubscribe();
    };
  }, []);

  // Register New Patient Handler
  const handleAddPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPatient.fullName.trim() || !newPatient.location.trim()) {
      alert('Nama Lengkap dan Lokasi Pasien Wajib diisi!');
      return;
    }

    setAddLoading(true);
    try {
      const payload = {
        full_name: newPatient.fullName,
        age: newPatient.age ? parseInt(newPatient.age) : null,
        gender: newPatient.gender,
        location: newPatient.location,
        is_online: true
      };

      const { error } = await supabase.from('patients').insert([payload]);
      if (error) throw error;

      alert(`Pasien baru "${newPatient.fullName}" berhasil terdaftar!`);
      setNewPatient({ fullName: '', age: '', gender: 'Laki-laki', location: '' });
      setShowAddPatientModal(false);
      fetchPatientsAndLogs();
    } catch (err: any) {
      alert('Gagal meregister pasien: ' + err.message);
    } finally {
      setAddLoading(false);
    }
  };

  // MQTT Simulator Payload Publisher
  const handlePublishMqttPayload = () => {
    const topic = `renopatch/telemetry/${selectedPatientForSim}`;
    const payload = {
      patient_id: selectedPatientForSim,
      heart_rate: simData.heart_rate,
      spo2: simData.spo2,
      skin_temp: simData.skin_temp,
      env_temp: simData.env_temp,
      env_humidity: simData.env_humidity,
      gsr_value: simData.gsr_value,
      activity_level: simData.activity_level,
      battery_level: simData.battery_level,
    };

    mqttService.publish(topic, payload);
    fetchPatientsAndLogs();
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
    // 1. Search by patient name or patient ID or trigger reason
    const query = alarmSearchQuery.toLowerCase().trim();
    if (query !== '') {
      const matchName = alm.patient_name.toLowerCase().includes(query);
      const matchId = alm.patient_id.toLowerCase().includes(query);
      const matchReason = alm.trigger_reason.toLowerCase().includes(query);
      if (!matchName && !matchId && !matchReason) return false;
    }

    // 2. Filter by Risk Level
    if (alarmRiskFilter !== 'ALL' && alm.risk_level !== alarmRiskFilter) {
      return false;
    }

    // 3. Filter by Status (Handled vs Unhandled)
    if (alarmStatusFilter === 'handled' && !alm.is_handled) return false;
    if (alarmStatusFilter === 'unhandled' && alm.is_handled) return false;

    return true;
  });

  // Counters
  const totalPatients = patients.length;
  const onlineCount = patients.filter(p => p.is_online).length;
  const highRiskCount = patients.filter(p => p.latest_log?.risk_category === 'High').length;
  const moderateRiskCount = patients.filter(p => p.latest_log?.risk_category === 'Moderate').length;

  // Unique locations list for dropdown
  const uniqueLocations = Array.from(new Set(patients.map(p => p.location).filter(Boolean)));

  // Count active filters
  const activeFilterCount = (filterRisk !== 'All' ? 1 : 0) + 
                            (filterStatus !== 'All' ? 1 : 0) + 
                            (filterGender !== 'All' ? 1 : 0) + 
                            (filterLocation !== 'All' ? 1 : 0);

  const resetAllFilters = () => {
    setFilterRisk('All');
    setFilterStatus('All');
    setFilterGender('All');
    setFilterLocation('All');
    setSearchQuery('');
  };

  // Filter & Search Patient
  const filteredPatients = patients.filter(p => {
    const matchesSearch = p.full_name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          p.location.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;

    // Filter Risk
    if (filterRisk !== 'All') {
      const cat = p.latest_log?.risk_category || 'Low';
      if (filterRisk === 'High' && cat !== 'High') return false;
      if (filterRisk === 'Moderate' && cat !== 'Moderate') return false;
      if (filterRisk === 'Low' && cat !== 'Low') return false;
    }

    // Filter Online Status
    if (filterStatus !== 'All') {
      if (filterStatus === 'Online' && !p.is_online) return false;
      if (filterStatus === 'Offline' && p.is_online) return false;
    }

    // Filter Gender
    if (filterGender !== 'All' && p.gender !== filterGender) return false;

    // Filter Location
    if (filterLocation !== 'All' && p.location !== filterLocation) return false;

    return true;
  });

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gradient-to-tr dark:from-[#060814] dark:via-[#090D16] dark:to-[#121A2E] text-slate-800 dark:text-white transition-colors duration-250 font-sans flex flex-col md:flex-row">
      
      {/* Sidebar Component */}
      <Sidebar onOpenMqttSimulator={() => setShowMqttSimulator(true)} />

      <MqttSimulatorModal
        isOpen={showMqttSimulator}
        onClose={() => setShowMqttSimulator(false)}
        patients={patients.map(p => ({ id: p.id, full_name: p.full_name, location: p.location }))}
        onPublished={fetchPatientsAndLogs}
      />

      {/* Main Content View */}
      <main className="flex-1 py-8 px-4 sm:px-6 lg:px-8 overflow-y-auto">
        
        {/* Top Bar Banner */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 pb-4 border-b border-slate-200 dark:border-[#1E293B] gap-4">
          <div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              {activeTab === 'patients' ? 'Dashboard Pengguna' : 'Log Alarm Pasien'}
              <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">REALTIME</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold mt-0.5">
              {activeTab === 'patients' 
                ? 'Ringkasan seluruh pengguna yang terhubung' 
                : 'Pemantauan terpadu seluruh peringatan & alarm risiko klinis pasien'}
            </p>
          </div>

          {activeTab === 'alarms' && (
            <button
              onClick={fetchAlarmLogs}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 transition cursor-pointer"
              title="Refresh Data Log Alarm"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh Log</span>
            </button>
          )}
        </div>

        {/* Metric Counters Glances (3 Cards) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-8">
          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 block">
              {activeTab === 'patients' ? 'Total Pengguna' : 'Total Alarm Recorded'}
            </span>
            <strong className="text-2xl font-black text-slate-900 dark:text-white block mt-1">
              {activeTab === 'patients' ? `${totalPatients} Pengguna` : `${alarmLogs.length} Log`}
            </strong>
          </div>

          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 block">
              {activeTab === 'patients' ? 'Pengguna Online' : 'Belum Tertangani'}
            </span>
            <strong className={`text-2xl font-black block mt-1 flex items-center gap-2 ${
              activeTab === 'patients' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
            }`}>
              {activeTab === 'patients' ? (
                <>
                  {onlineCount} Active
                  {onlineCount > 0 && <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping"></span>}
                </>
              ) : (
                <>
                  {alarmLogs.filter(a => !a.is_handled).length} Alarm
                  {alarmLogs.filter(a => !a.is_handled).length > 0 && (
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-ping"></span>
                  )}
                </>
              )}
            </strong>
          </div>

          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 block">
              {activeTab === 'patients' ? 'Risiko Tinggi (High Risk)' : 'Sudah Tertangani'}
            </span>
            <strong className={`text-2xl font-black block mt-1 ${
              activeTab === 'patients' 
                ? (highRiskCount > 0 ? 'text-rose-600 dark:text-rose-400 animate-pulse' : 'text-slate-400 dark:text-slate-500')
                : 'text-emerald-600 dark:text-emerald-400'
            }`}>
              {activeTab === 'patients' ? `${highRiskCount} Kasus` : `${alarmLogs.filter(a => a.is_handled).length} Alarm`}
            </strong>
          </div>
        </div>

        {/* CONDITION 1: PATIENTS TAB */}
        {activeTab === 'patients' && (
          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
            {/* Header & Controls */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Daftar Pengguna Terdaftar</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Total {filteredPatients.length} pengguna aktif dalam monitoring</p>
              </div>

              <div className="flex items-center gap-3 w-full md:w-auto">
                <button
                  onClick={() => setShowAddPatientModal(true)}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition shadow-md shadow-indigo-600/20 cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>+ Registrasi Pasien</span>
                </button>

                <div className="relative flex-1 md:w-64">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Cari nama / pos..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#0d131f] border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 transition"
                  />
                </div>

                <button
                  onClick={() => setShowFilterWindow(true)}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    activeFilterCount > 0
                      ? 'bg-indigo-600 border-indigo-600 text-white shadow-md shadow-indigo-500/20'
                      : 'bg-slate-50 dark:bg-[#0d131f] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Filter</span>
                  {activeFilterCount > 0 && (
                    <span className="h-5 w-5 rounded-full bg-teal-400 text-slate-900 text-[10px] font-black flex items-center justify-center ml-0.5">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Active Filter Badges */}
            {(activeFilterCount > 0 || searchQuery.trim() !== '') && (
              <div className="flex items-center gap-2 flex-wrap text-xs mb-5">
                <span className="text-[10px] uppercase font-bold text-slate-400">Filter Aktif:</span>

                {filterRisk !== 'All' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                    Risiko: {filterRisk}
                    <X className="h-3 w-3 cursor-pointer hover:text-rose-500" onClick={() => setFilterRisk('All')} />
                  </span>
                )}

                {filterStatus !== 'All' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    Status: {filterStatus}
                    <X className="h-3 w-3 cursor-pointer hover:text-rose-500" onClick={() => setFilterStatus('All')} />
                  </span>
                )}

                {filterGender !== 'All' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                    Gender: {filterGender}
                    <X className="h-3 w-3 cursor-pointer hover:text-rose-500" onClick={() => setFilterGender('All')} />
                  </span>
                )}

                {filterLocation !== 'All' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
                    Pos: {filterLocation}
                    <X className="h-3 w-3 cursor-pointer hover:text-rose-500" onClick={() => setFilterLocation('All')} />
                  </span>
                )}

                <button
                  onClick={resetAllFilters}
                  className="text-[10px] font-bold text-rose-500 hover:underline ml-1 cursor-pointer"
                >
                  Reset Semua Filter
                </button>
              </div>
            )}

            <div className="overflow-x-auto">
              {loading ? (
                <div className="flex justify-center items-center py-20">
                  <div className="h-8 w-8 border-4 border-t-transparent border-indigo-600 rounded-full animate-spin"></div>
                </div>
              ) : filteredPatients.length > 0 ? (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-extrabold uppercase tracking-wider bg-slate-50/60 dark:bg-slate-900/50 rounded-t-xl">
                      <th className="py-3.5 px-3 rounded-l-xl">No</th>
                      <th className="py-3.5 px-3">ID Pengguna</th>
                      <th className="py-3.5 px-3">Nama</th>
                      <th className="py-3.5 px-3">Usia</th>
                      <th className="py-3.5 px-3">Lokasi</th>
                      <th className="py-3.5 px-3">Status</th>
                      <th className="py-3.5 px-3">TAKRI Score</th>
                      <th className="py-3.5 px-3">Risiko</th>
                      <th className="py-3.5 px-3">Terakhir Update</th>
                      <th className="py-3.5 px-3 text-center rounded-r-xl">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-850 text-xs">
                    {filteredPatients.map((pat, idx) => {
                      const userCode = pat.id.startsWith('p') ? `P00${idx + 1}` : pat.id;
                      const score = pat.latest_log?.takri_score ?? '—';
                      const cat = pat.latest_log?.risk_category || 'Low';
                      
                      let riskBadge = 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-bold';
                      let riskLabel = 'Low Risk';
                      if (cat === 'High') {
                        riskBadge = 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-bold animate-pulse';
                        riskLabel = 'High Risk';
                      } else if (cat === 'Moderate' || cat === 'Medium') {
                        riskBadge = 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 font-bold';
                        riskLabel = 'Moderate';
                      }

                      return (
                        <tr key={pat.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-850/50 transition">
                          <td className="py-3.5 px-3 font-semibold text-slate-400">{idx + 1}</td>
                          <td className="py-3.5 px-3 font-extrabold text-indigo-600 dark:text-indigo-400">{userCode}</td>
                          <td className="py-3.5 px-3 font-bold text-slate-900 dark:text-white">{pat.full_name}</td>
                          <td className="py-3.5 px-3 font-semibold text-slate-600 dark:text-slate-300">{pat.age ? `${pat.age} thn` : '—'}</td>
                          <td className="py-3.5 px-3 font-semibold text-slate-600 dark:text-slate-300">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3 text-slate-400" />
                              {pat.location}
                            </span>
                          </td>
                          <td className="py-3.5 px-3">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                              pat.is_online 
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20' 
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700'
                            }`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${pat.is_online ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`}></span>
                              {pat.is_online ? 'Online' : 'Offline'}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 font-extrabold text-slate-900 dark:text-white">{score}</td>
                          <td className="py-3.5 px-3">
                            <span className={`inline-block px-2.5 py-0.5 rounded-md text-[10px] ${riskBadge}`}>
                              {riskLabel}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-slate-500 dark:text-slate-400 font-medium text-[11px]">
                            {pat.latest_log?.recorded_at ? (
                              <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3 text-slate-400" />
                                {new Date(pat.latest_log.recorded_at).toLocaleTimeString()}
                              </span>
                            ) : (
                              'Belum ada data'
                            )}
                          </td>
                          <td className="py-3.5 px-3 text-center">
                            <Link
                              href={`/patient/${pat.id}`}
                              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-600 hover:text-white dark:hover:bg-blue-600 text-slate-600 dark:text-slate-300 transition inline-flex items-center justify-center cursor-pointer shadow-sm"
                              title="Lihat Detail Monitoring Pasien"
                            >
                              <Eye className="h-4 w-4" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <div className="text-center py-16">
                  <AlertTriangle className="h-10 w-10 text-slate-400 mx-auto mb-3" />
                  <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">Tidak Menemukan Pengguna</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto mt-1">
                    Kategori pencarian atau filter risiko Anda saat ini tidak memiliki data pengguna.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* CONDITION 2: ALARMS TAB */}
        {activeTab === 'alarms' && (
          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
            {/* Alarm Controls & Filters */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Tabel Log Alarm Terintegrasi</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Total {filteredAlarms.length} alarm terdeteksi dalam sistem</p>
              </div>

              <div className="flex items-center gap-3 w-full md:w-auto flex-wrap md:flex-nowrap">
                {/* 1. Filter Nama Pasien / ID */}
                <div className="relative flex-1 md:w-64">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Filter nama pasien / ID..."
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
                      // Risk Icon & Badge
                      let riskIcon = <ShieldCheck className="h-4 w-4 text-emerald-500" />;
                      if (alm.risk_level === 'High') {
                        riskIcon = <AlertTriangle className="h-4 w-4 text-rose-500 animate-pulse" />;
                      } else if (alm.risk_level === 'Moderate') {
                        riskIcon = <AlertCircle className="h-4 w-4 text-amber-500" />;
                      }

                      // Event Time formatted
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
        )}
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



      {/* Modal / Window: Compact Multi-Parameter Patient Filter */}
      {showFilterWindow && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md shadow-2xl relative">
            
            <button
              onClick={() => setShowFilterWindow(false)}
              className="absolute top-5 right-5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-3 mb-5 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="h-10 w-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                <SlidersHorizontal className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Filter Pasien Terpadu</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Sesuaikan kriteria filter untuk mempersempit tabel</p>
              </div>
            </div>

            <div className="space-y-4 text-xs">
              
              {/* 1. Tingkat Risiko TAKRI */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">Tingkat Risiko TAKRI:</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'All', label: 'Semua Risiko' },
                    { id: 'High', label: '🔴 High Risk (≥70)' },
                    { id: 'Moderate', label: '🟡 Moderate (36-69)' },
                    { id: 'Low', label: '🟢 Low Risk (≤35)' }
                  ].map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFilterRisk(item.id)}
                      className={`py-2 px-3 rounded-xl font-bold border transition text-left cursor-pointer ${
                        filterRisk === item.id 
                          ? 'bg-indigo-600 border-indigo-600 text-white' 
                          : 'bg-slate-50 dark:bg-[#0d131f] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Status Patch Wearable */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">Status Sambungan Patch:</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'All', label: 'Semua Status' },
                    { id: 'Online', label: '⚡ Online' },
                    { id: 'Offline', label: '💤 Offline' }
                  ].map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFilterStatus(item.id)}
                      className={`py-2 px-2.5 rounded-xl font-bold border transition text-center cursor-pointer ${
                        filterStatus === item.id 
                          ? 'bg-emerald-600 border-emerald-600 text-white' 
                          : 'bg-slate-50 dark:bg-[#0d131f] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Filter Jenis Kelamin */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">Jenis Kelamin:</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'All', label: 'Semua Gender' },
                    { id: 'Laki-laki', label: 'Laki-laki' },
                    { id: 'Perempuan', label: 'Perempuan' }
                  ].map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFilterGender(item.id)}
                      className={`py-2 px-2.5 rounded-xl font-bold border transition text-center cursor-pointer ${
                        filterGender === item.id 
                          ? 'bg-purple-600 border-purple-600 text-white' 
                          : 'bg-slate-50 dark:bg-[#0d131f] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4. Filter Pos / Lokasi */}
              {uniqueLocations.length > 0 && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">Pos / Lokasi Pemantauan:</label>
                  <select
                    value={filterLocation}
                    onChange={(e) => setFilterLocation(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#0d131f] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-teal-500"
                  >
                    <option value="All">Semua Pos Pemantauan</option>
                    {uniqueLocations.map(loc => (
                      <option key={loc} value={loc}>{loc}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Action Footer Buttons */}
              <div className="flex gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="flex-1 py-2.5 rounded-xl font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 transition cursor-pointer"
                >
                  Reset Filter
                </button>
                <button
                  type="button"
                  onClick={() => setShowFilterWindow(false)}
                  className="flex-1 py-2.5 rounded-xl font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md transition cursor-pointer"
                >
                  Terapkan Filter ({filteredPatients.length} Pasien)
                </button>
              </div>

            </div>
          </div>
        </div>
      )}

    </div>
  );
}
