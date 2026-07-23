'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase, checkAndSeedMockData } from '@/lib/supabase';
import { mqttService, MqttMessageEvent, DEFAULT_MQTT_BROKER } from '@/lib/mqttService';
import ThemeToggle from '@/components/ThemeToggle';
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
  Database,
  Eye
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

  useEffect(() => {
    checkAndSeedMockData();
    fetchPatientsAndLogs();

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
      
      {/* Sidebar Navigation */}
      <aside className="w-full md:w-64 bg-white dark:bg-[#090d16]/90 border-r border-slate-200 dark:border-slate-850 p-5 flex flex-col justify-between shrink-0">
        <div>
          {/* Logo Brand */}
          <div className="flex items-center gap-3 mb-8">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-500 to-teal-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Activity className="h-6 w-6 text-white animate-pulse" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white">RENOPATCH-IP</h1>
              <p className="text-[10px] text-teal-600 dark:text-teal-400 font-bold uppercase tracking-wider">MQTT IoT Dashboard</p>
            </div>
          </div>

          {/* Menu items */}
          <nav className="space-y-1 text-xs font-semibold">
            <a 
              href="#overview" 
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-600/20 text-indigo-600 dark:text-indigo-400 border border-indigo-150 dark:border-indigo-500/30"
            >
              <Users className="h-4 w-4" />
              Dasbor Monitoring Pengguna
            </a>

            <button
              onClick={() => setShowMqttSimulator(true)}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer text-left"
            >
              <Radio className="h-4 w-4 text-teal-500" />
              Simulator Payload MQTT
            </button>
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-850 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-semibold">{operatorName}</span>
            <ThemeToggle />
          </div>
          <button 
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold bg-rose-50 dark:bg-rose-650/15 border border-rose-150 dark:border-rose-500/25 text-rose-600 dark:text-rose-455 hover:bg-rose-100 transition cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar Operator
          </button>
        </div>
      </aside>

      {/* Main Content View */}
      <main className="flex-1 py-8 px-4 sm:px-6 lg:px-8 overflow-y-auto">
        
        {/* Top Bar Banner */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 pb-4 border-b border-slate-200 dark:border-[#1E293B] gap-4">
          <div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              Dashboard Pengguna
              <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">REALTIME</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold mt-0.5">Ringkasan seluruh pengguna yang terhubung</p>
          </div>
        </div>

        {/* Metric Counters Glances (3 Cards) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-8">
          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 block">Total Pengguna</span>
            <strong className="text-2xl font-black text-slate-900 dark:text-white block mt-1">{totalPatients} Pengguna</strong>
          </div>

          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 block">Pengguna Online</span>
            <strong className="text-2xl font-black text-emerald-600 dark:text-emerald-400 block mt-1 flex items-center gap-2">
              {onlineCount} Active
              {onlineCount > 0 && <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping"></span>}
            </strong>
          </div>

          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 block">Risiko Tinggi (High Risk)</span>
            <strong className={`text-2xl font-black block mt-1 ${highRiskCount > 0 ? 'text-rose-600 dark:text-rose-400 animate-pulse' : 'text-slate-400 dark:text-slate-500'}`}>
              {highRiskCount} Kasus
            </strong>
          </div>
        </div>

        {/* Patients Table Workspace */}
        <div className="bg-white dark:bg-[#111827]/60 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-sm dark:shadow-2xl">
          
          {/* Compact Search & Filter Bar */}
          <div className="flex flex-col gap-3 mb-6 border-b border-slate-100 dark:border-slate-850 pb-5">
            <div className="flex flex-col md:flex-row justify-between items-center gap-3">
              {/* Search Bar */}
              <div className="relative w-full md:w-80">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Search className="h-4 w-4 text-slate-400" />
                </span>
                <input
                  type="text"
                  placeholder="Cari nama pasien / lokasi pos..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#0d131f] border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 transition"
                />
              </div>

              {/* Compact Filter Window Button & Refresh */}
              <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                <button
                  onClick={() => setShowFilterWindow(true)}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    activeFilterCount > 0
                      ? 'bg-indigo-600 border-indigo-600 text-white shadow-md shadow-indigo-500/20'
                      : 'bg-slate-50 dark:bg-[#0d131f] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Filter Pasien</span>
                  {activeFilterCount > 0 && (
                    <span className="h-5 w-5 rounded-full bg-teal-400 text-slate-900 text-[10px] font-black flex items-center justify-center ml-0.5">
                      {activeFilterCount}
                    </span>
                  )}
                </button>

                <button
                  onClick={fetchPatientsAndLogs}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 transition cursor-pointer"
                  title="Refresh Data Pengguna"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* Active Filter Badges */}
            {(activeFilterCount > 0 || searchQuery.trim() !== '') && (
              <div className="flex items-center gap-2 flex-wrap text-xs pt-1">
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
          </div>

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
                      riskBadge = 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-extrabold uppercase animate-pulse';
                      riskLabel = 'HIGH RISK';
                    } else if (cat === 'Moderate') {
                      riskBadge = 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 font-bold';
                      riskLabel = 'Moderate Risk';
                    }

                    const updateTime = pat.latest_log?.recorded_at 
                      ? new Date(pat.latest_log.recorded_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).replace(/\./g, ':')
                      : '—';

                    return (
                      <tr 
                        key={pat.id} 
                        className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 border-b border-slate-100 dark:border-slate-850 transition"
                      >
                        <td className="py-3.5 px-3 font-semibold text-slate-400">{idx + 1}</td>
                        <td className="py-3.5 px-3 font-mono font-bold text-indigo-600 dark:text-indigo-400 text-xs">{userCode}</td>
                        <td className="py-3.5 px-3 font-bold text-slate-800 dark:text-white">{pat.full_name}</td>
                        <td className="py-3.5 px-3 text-slate-600 dark:text-slate-300">{pat.age ? `${pat.age}` : '—'}</td>
                        <td className="py-3.5 px-3 text-slate-600 dark:text-slate-300 font-medium">{pat.location}</td>
                        <td className="py-3.5 px-3">
                          {pat.is_online ? (
                            <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold text-xs">
                              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping"></span>
                              Online
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-slate-400 dark:text-slate-500 font-semibold text-xs">
                              <span className="h-2 w-2 rounded-full bg-slate-400"></span>
                              Offline
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 font-extrabold text-slate-900 dark:text-white text-sm">{score}</td>
                        <td className="py-3.5 px-3">
                          <span className={`inline-block px-2.5 py-1 rounded-lg text-[11px] ${riskBadge}`}>
                            {riskLabel}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">{updateTime}</td>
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

      </main>



      {/* Modal / Drawer: Embedded MQTT Telemetry Simulator */}
      {showMqttSimulator && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-end">
          <div className="bg-white dark:bg-[#0d131f] border-l border-slate-200 dark:border-slate-800 w-full max-w-lg h-full p-6 overflow-y-auto shadow-2xl flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center pb-4 mb-5 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Radio className="h-5 w-5 text-teal-500" />
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">MQTT Payload Simulator</h3>
                </div>
                <button
                  onClick={() => setShowMqttSimulator(false)}
                  className="p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Target Patient selector */}
              <div className="mb-5 space-y-1.5 text-xs">
                <label className="font-bold text-slate-600 dark:text-slate-400">Pilih Pengguna Target MQTT:</label>
                <select
                  value={selectedPatientForSim}
                  onChange={(e) => setSelectedPatientForSim(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold"
                >
                  {patients.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} ({p.location}) — ID: {p.id}
                    </option>
                  ))}
                </select>
              </div>

              {/* Sliders for custom IoT sensor values */}
              <div className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-4 text-xs">
                <h4 className="font-bold text-slate-700 dark:text-slate-300">Simulasi Payload Telemetri ESP32:</h4>

                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between font-semibold mb-1">
                      <span className="text-slate-500">Heart Rate (bpm):</span>
                      <span className="text-slate-900 dark:text-white font-bold">{simData.heart_rate} bpm</span>
                    </div>
                    <input
                      type="range" min="40" max="150" value={simData.heart_rate}
                      onChange={(e) => setSimData(prev => ({ ...prev, heart_rate: parseInt(e.target.value) }))}
                      className="w-full accent-teal-500 h-1.5 rounded-lg cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between font-semibold mb-1">
                      <span className="text-slate-500">Oxygen SpO₂ (%):</span>
                      <span className="text-slate-900 dark:text-white font-bold">{simData.spo2} %</span>
                    </div>
                    <input
                      type="range" min="80" max="100" value={simData.spo2}
                      onChange={(e) => setSimData(prev => ({ ...prev, spo2: parseInt(e.target.value) }))}
                      className="w-full accent-teal-500 h-1.5 rounded-lg cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between font-semibold mb-1">
                      <span className="text-slate-500">Indeks Hidrasi GSR (%):</span>
                      <span className="text-slate-900 dark:text-white font-bold">{simData.gsr_value} %</span>
                    </div>
                    <input
                      type="range" min="5" max="95" value={simData.gsr_value}
                      onChange={(e) => setSimData(prev => ({ ...prev, gsr_value: parseInt(e.target.value) }))}
                      className="w-full accent-teal-500 h-1.5 rounded-lg cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between font-semibold mb-1">
                      <span className="text-slate-500">Suhu Lingkungan (°C):</span>
                      <span className="text-slate-900 dark:text-white font-bold">{simData.env_temp} °C</span>
                    </div>
                    <input
                      type="range" min="15" max="45" step="0.5" value={simData.env_temp}
                      onChange={(e) => setSimData(prev => ({ ...prev, env_temp: parseFloat(e.target.value) }))}
                      className="w-full accent-teal-500 h-1.5 rounded-lg cursor-pointer"
                    />
                  </div>
                </div>

                <button
                  onClick={handlePublishMqttPayload}
                  className="w-full mt-2 py-3 rounded-xl text-xs font-bold bg-gradient-to-r from-indigo-600 to-teal-600 text-white hover:from-indigo-700 shadow-md cursor-pointer flex items-center justify-center gap-2"
                >
                  <Send className="h-4 w-4" />
                  Publish JSON Payload ke Broker MQTT
                </button>
              </div>

              {/* Log History stream */}
              <div className="mt-6 border-t border-slate-200 dark:border-slate-800 pt-4">
                <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">Live Stream Log MQTT:</h4>
                <div className="bg-slate-900 text-slate-200 rounded-2xl p-3 font-mono text-[10px] h-36 overflow-y-auto space-y-2">
                  {mqttLogHistory.length > 0 ? (
                    mqttLogHistory.map((log, idx) => (
                      <div key={idx} className="border-b border-slate-800 pb-1">
                        <span className="text-teal-400">[{log.timestamp.substring(11, 19)}]</span> <span className="text-indigo-300">{log.topic}</span>
                        <pre className="text-slate-400 overflow-x-auto">{JSON.stringify(log.payload)}</pre>
                      </div>
                    ))
                  ) : (
                    <div className="text-slate-500 italic text-center py-4">Belum ada pesan MQTT yang diterima.</div>
                  )}
                </div>
              </div>

            </div>

            <button
              onClick={() => setShowMqttSimulator(false)}
              className="w-full mt-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 transition cursor-pointer"
            >
              Tutup Drawer Simulator
            </button>
          </div>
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
