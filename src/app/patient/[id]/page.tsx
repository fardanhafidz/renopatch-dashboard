'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { calculateTakriScore, TelemetryData } from '@/lib/takri';
import ThemeToggle from '@/components/ThemeToggle';
import { 
  Heart, 
  Thermometer, 
  Droplet, 
  Activity, 
  Battery, 
  Wifi, 
  WifiOff, 
  User, 
  MapPin, 
  Sliders, 
  AlertTriangle,
  ArrowLeft,
  Calendar,
  AlertOctagon,
  FileText,
  Send,
  Printer,
  Sparkles,
  RefreshCw,
  Plus,
  HelpCircle
} from 'lucide-react';
import Link from 'next/link';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  Tooltip, 
  CartesianGrid 
} from 'recharts';

interface Patient {
  id: string;
  full_name: string;
  age: number | null;
  gender: string;
  location: string;
  is_online: boolean;
}

interface TelemetryLog {
  id: string;
  heart_rate: number;
  spo2: number;
  skin_temp: number;
  env_temp: number;
  env_humidity: number;
  gsr_value: number;
  activity_level: string;
  takri_score: number;
  risk_category: string;
  battery_level: number;
  recorded_at: string;
}

interface ClinicalNote {
  id: string;
  author_name: string;
  author_role: string;
  note_text: string;
  created_at: string;
}

interface AlarmLog {
  id: string;
  type: 'CRITICAL_GSR' | 'CRITICAL_HR' | 'CRITICAL_SPO2' | 'HEAT_STROKE_RISK';
  message: string;
  timestamp: string;
  status: 'ACTIVE' | 'ACKNOWLEDGED';
}

export default function NakesPatientDetail() {
  const router = useRouter();
  const params = useParams();
  const patientId = params.id as string;

  // Patient states
  const [patient, setPatient] = useState<Patient | null>(null);
  const [telemetryLogs, setTelemetryLogs] = useState<TelemetryLog[]>([]);
  const [clinicalNotes, setClinicalNotes] = useState<ClinicalNote[]>([]);
  const [alarmLogs, setAlarmLogs] = useState<AlarmLog[]>([]);
  const [loading, setLoading] = useState(true);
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

  // New Clinical Note Form states
  const [operatorName, setOperatorName] = useState('Dr. Renopatch');
  const [operatorRole, setOperatorRole] = useState('Dokter Spesialis');
  const [noteText, setNoteText] = useState('');
  const [noteSubmitting, setNoteSubmitting] = useState(false);

  // Recommendations tab state
  const [activeRecTab, setActiveRecTab] = useState<'keperawatan' | 'gizi' | 'radiologi' | 'laboratorium' | 'lingkungan'>('keperawatan');

  // Verify authentication on mount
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
  }, [router]);

  // Load all logs
  const loadPatientData = async () => {
    if (!patientId) return;
    try {
      // 1. Fetch patient detail
      const { data: pat, error: patErr } = await supabase
        .from('patients')
        .select('*')
        .eq('id', patientId)
        .single();
      if (patErr) throw patErr;
      setPatient(pat);

      // 2. Fetch logs
      const { data: logs, error: logsErr } = await supabase
        .from('telemetry_logs')
        .select('*')
        .eq('patient_id', patientId)
        .order('recorded_at', { ascending: false })
        .limit(30);
      if (logsErr) throw logsErr;
      
      const sortedLogs = (logs || []).reverse();
      setTelemetryLogs(sortedLogs);

      // 3. Fetch clinical notes
      const { data: notes, error: notesErr } = await supabase
        .from('clinical_notes')
        .select('*')
        .eq('patient_id', patientId)
        .order('created_at', { ascending: false });
      if (notesErr) throw notesErr;
      setClinicalNotes(notes || []);

      generateAlarms(sortedLogs);
      setLastFetchTime(Date.now());

    } catch (e) {
      console.error('Error loading patient detailed records:', e);
    } finally {
      setLoading(false);
    }
  };

  const generateAlarms = (logs: TelemetryLog[]) => {
    const alarms: AlarmLog[] = [];
    logs.forEach((log, index) => {
      const time = new Date(log.recorded_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      
      if (log.gsr_value < 30) {
        alarms.push({
          id: `alarm-gsr-${index}`,
          type: 'CRITICAL_GSR',
          message: `Nilai GSR kritis (${log.gsr_value}%) terdeteksi, risiko dehidrasi ginjal berat cito!`,
          timestamp: time,
          status: 'ACTIVE'
        });
      }
      if (log.heart_rate > 105) {
        alarms.push({
          id: `alarm-hr-${index}`,
          type: 'CRITICAL_HR',
          message: `Takikardia terdeteksi (${log.heart_rate} bpm), pertimbangkan rehidrasi cairan.`,
          timestamp: time,
          status: 'ACTIVE'
        });
      }
      if (log.spo2 < 93) {
        alarms.push({
          id: `alarm-spo2-${index}`,
          type: 'CRITICAL_SPO2',
          message: `Saturasi oksigen rendah (${log.spo2}%), berikan suplesi oksigen nasal prong.`,
          timestamp: time,
          status: 'ACTIVE'
        });
      }
      if (log.env_temp >= 38 && log.activity_level === 'High') {
        alarms.push({
          id: `alarm-heat-${index}`,
          type: 'HEAT_STROKE_RISK',
          message: `Suhu ekstrem (${log.env_temp}°C) & aktivitas berat memicu Exertional AKI!`,
          timestamp: time,
          status: 'ACTIVE'
        });
      }
    });
    setAlarmLogs(alarms.reverse());
  };

  useEffect(() => {
    loadPatientData();

    const sub = supabase.channel(`patient_detail_${patientId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'telemetry_logs', filter: `patient_id=eq.${patientId}` }, () => {
        loadPatientData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clinical_notes', filter: `patient_id=eq.${patientId}` }, () => {
        loadPatientData();
      })
      .subscribe();

    return () => {
      sub.unsubscribe();
    };
  }, [patientId]);

  const handleSubmitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;

    setNoteSubmitting(true);
    try {
      const payload = {
        patient_id: patientId,
        author_name: operatorName,
        author_role: operatorRole,
        note_text: noteText,
      };

      const { error } = await supabase.from('clinical_notes').insert([payload]);
      if (error) throw error;
      
      setNoteText('');
      loadPatientData();
    } catch (err: any) {
      alert('Gagal mengirim rekomendasi: ' + err.message);
    } finally {
      setNoteSubmitting(false);
    }
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#070913] flex justify-center items-center">
        <div className="h-10 w-10 border-4 border-t-transparent border-indigo-600 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#070913] text-white flex flex-col justify-center items-center p-4">
        <AlertTriangle className="h-12 w-12 text-rose-500 mb-3" />
        <h2 className="text-lg font-bold text-slate-800 dark:text-white">Pengguna Tidak Ditemukan</h2>
        <Link href="/dashboard" className="text-sm text-indigo-500 hover:underline mt-4 flex items-center gap-1">
          <ArrowLeft className="h-4 w-4" /> Kembali ke Dashboard
        </Link>
      </div>
    );
  }

  const latestLog = telemetryLogs.length > 0 ? telemetryLogs[telemetryLogs.length - 1] : null;

  const chartData = telemetryLogs.map(l => ({
    time: new Date(l.recorded_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    TAKRI: l.takri_score,
    HR: l.heart_rate,
    GSR: l.gsr_value,
    SpO2: l.spo2
  }));

  const getAllInterprofessionalRecs = () => {
    const gsr = latestLog?.gsr_value || 65;
    const temp = latestLog?.env_temp || 29;

    return {
      keperawatan: [
        'Anjurkan tirah baring posisi fowler jika mengalami sesak atau takikardia.',
        gsr < 35 
          ? 'Kolaborasi pemberian terapi cairan oral/IV. Pantau balance cairan ketat per jam.' 
          : 'Monitor dehidrasi klinis (turgor kulit, mukosa mulut) setiap shift.',
        'Lakukan evaluasi tingkat kecemasan pengguna terkait pemakaian patch.'
      ],
      gizi: [
        gsr < 35
          ? 'Berikan rehidrasi oral elektrolit isotonic 500-1000ml dalam 2 jam pertama.'
          : 'Berikan asupan diet rendah sodium jika terdeteksi overload cairan.',
        'Pertahankan hidrasi harian minimal 2.5 - 3 liter jika toleransi kardiovaskular baik.'
      ],
      radiologi: [
        'Persiapkan rontgen thorax portable jika terdapat kecurigaan efusi pleura / overload cairan.',
        'Jadwalkan USG Renal/Vaskular jika fungsi ginjal (TAKRI score) terus memburuk di atas 70.'
      ],
      laboratorium: [
        'Cek serum elektrolit cito (Natrium, Kalium, Klorida) untuk menilai keparahan dehidrasi.',
        'Lakukan pemeriksaan ureum, kreatinin serum harian, dan hitung eGFR berkala.',
        'Lakukan pemeriksaan urinalisis lengkap (cek BJ urine dan hematuria).'
      ],
      lingkungan: [
        temp >= 35
          ? 'Suhu pos sangat panas! Pindahkan pengguna ke ruangan AC atau pasang kipas angin portable.'
          : 'Pastikan sirkulasi udara di pos pantau optimal untuk mencegah evaporasi keringat berlebih.',
        'Hindari paparan sinar matahari langsung di siang hari.'
      ]
    };
  };

  return (
    <div className="min-h-screen py-8 px-4 sm:px-6 lg:px-8 bg-slate-50 dark:bg-gradient-to-tr dark:from-[#060814] dark:via-[#090D16] dark:to-[#121A2E] text-slate-800 dark:text-white transition-colors duration-250 font-sans">
      
      {/* Detail header nav */}
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center mb-8 pb-6 border-b border-slate-200 dark:border-[#1E293B] gap-4 print:hidden">
        
        <Link 
          href="/dashboard" 
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
        >
          <ArrowLeft className="h-4 w-4" />
          Dashboard Utama
        </Link>

        {/* Patient overview */}
        <div className="text-center md:text-left flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <User className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              {patient.full_name}
              <span className="text-[10px] bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-400 font-bold px-2 py-0.5 rounded">PENGGUNA</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">{patient.gender} • {patient.age ? `${patient.age} Tahun` : 'Usia —'} • Pos: {patient.location}</p>
          </div>
        </div>

        <div className="flex gap-2 items-center w-full md:w-auto justify-end">
          <ThemeToggle />
          
          <button 
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 transition shadow-md shadow-indigo-500/10 cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Cetak Laporan Medis
          </button>
          
          <button 
            onClick={loadPatientData}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 transition cursor-pointer"
            title="Refresh Data Pengguna"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Printable Report Header Page */}
      <div className="hidden print:block mb-8 border-b-2 border-black pb-4">
        <h1 className="text-2xl font-black text-center uppercase tracking-wider">Laporan Pemantauan Lapangan Terpadu</h1>
        <h2 className="text-lg font-bold text-center uppercase text-slate-650">SISTEM INTEGRASI RENOPATCH-IP (MQTT)</h2>
        <div className="mt-6 grid grid-cols-2 gap-4 text-sm">
          <div><strong>Nama Pengguna:</strong> {patient.full_name}</div>
          <div><strong>Jenis Kelamin / Usia:</strong> {patient.gender} / {patient.age ? `${patient.age} Tahun` : '—'}</div>
          <div><strong>Lokasi Pos / Kamar:</strong> {patient.location}</div>
          <div><strong>Tanggal Cetak:</strong> {new Date().toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</div>
        </div>
      </div>

      {/* Main Grid View */}
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Side: Vitals counters & Live charts (8 Cols) */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 print:grid-cols-4">
            
            {/* TAKRI SCORE card */}
            <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm relative overflow-hidden">
              <span className="text-[10px] font-extrabold uppercase text-slate-400 dark:text-slate-500 block">TAKRI Risk Index</span>
              {latestLog ? (
                <div className="mt-1 flex items-baseline gap-1">
                  <strong className="text-2xl font-black text-slate-900 dark:text-white">{latestLog.takri_score}</strong>
                  <span className="text-[10px] text-slate-500 font-bold">/100</span>
                  <span className={`ml-2 text-[9px] font-black uppercase px-2 py-0.5 rounded ${
                    latestLog.risk_category === 'High' 
                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 animate-pulse' 
                      : latestLog.risk_category === 'Moderate'
                      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                      : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  }`}>
                    {latestLog.risk_category}
                  </span>
                </div>
              ) : (
                <span className="text-slate-450 block italic mt-1 text-xs">No Data</span>
              )}
            </div>

            {/* HR Card */}
            <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <span className="text-[10px] font-extrabold uppercase text-slate-400 dark:text-slate-500 block flex items-center gap-1">
                <Heart className="h-3 w-3 text-rose-500" />
                Heart Rate
              </span>
              {latestLog ? (
                <div className="mt-1">
                  <strong className="text-2xl font-black text-slate-900 dark:text-white">{latestLog.heart_rate}</strong>
                  <span className="text-xs text-slate-500 ml-1">bpm</span>
                </div>
              ) : (
                <span className="text-slate-450 block italic mt-1 text-xs">No Data</span>
              )}
            </div>

            {/* SpO2 Card */}
            <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <span className="text-[10px] font-extrabold uppercase text-slate-400 dark:text-slate-500 block flex items-center gap-1">
                <Activity className="h-3.5 w-3.5 text-sky-400" />
                Oxygen SpO₂
              </span>
              {latestLog ? (
                <div className="mt-1">
                  <strong className="text-2xl font-black text-slate-900 dark:text-white">{latestLog.spo2}</strong>
                  <span className="text-xs text-slate-500 ml-1">%</span>
                </div>
              ) : (
                <span className="text-slate-450 block italic mt-1 text-xs">No Data</span>
              )}
            </div>

            {/* GSR Hydration Card */}
            <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
              <span className="text-[10px] font-extrabold uppercase text-slate-400 dark:text-slate-500 block flex items-center gap-1">
                <Droplet className="h-3.5 w-3.5 text-teal-400" />
                GSR Hydration
              </span>
              {latestLog ? (
                <div className="mt-1">
                  <strong className="text-2xl font-black text-slate-900 dark:text-white">{latestLog.gsr_value}</strong>
                  <span className="text-xs text-slate-500 ml-1">%</span>
                </div>
              ) : (
                <span className="text-slate-450 block italic mt-1 text-xs">No Data</span>
              )}
            </div>

          </div>

          {/* Area Chart visualization */}
          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm dark:shadow-2xl print:border-slate-300 print:shadow-none">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Grafik Tren Dinamis (TAKRI & Hidrasi GSR)</h3>
            
            <div className="h-72 w-full">
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorTakri" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="colorGsr" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0d9488" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="#0d9488" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" className="dark:stroke-slate-800" />
                    <XAxis dataKey="time" stroke="#94a3b8" fontSize={9} />
                    <YAxis stroke="#94a3b8" fontSize={9} domain={[0, 100]} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', color: '#fff', fontSize: '11px', borderRadius: '10px' }} />
                    <Area type="monotone" dataKey="TAKRI" stroke="#6366f1" strokeWidth={2} fillOpacity={1} fill="url(#colorTakri)" name="Skor TAKRI" />
                    <Area type="monotone" dataKey="GSR" stroke="#0d9488" strokeWidth={2} fillOpacity={1} fill="url(#colorGsr)" name="Hidrasi GSR (%)" />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50 dark:bg-slate-900/30 text-xs text-slate-450 italic">
                  Belum ada log telemetri yang tersedia untuk membuat grafik tren
                </div>
              )}
            </div>
          </div>

          {/* Interprofessional clinical recommendation workspace */}
          {(() => {
            const allRecs = getAllInterprofessionalRecs();
            return (
              <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm dark:shadow-2xl print:border-slate-300 print:shadow-none">
                <div className="flex items-center gap-2 mb-5 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <Sparkles className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Rekomendasi Klinis Interprofessional (Panduan Lapangan)</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Panduan asuhan medis lintas profesi terintegrasi untuk manajemen risiko AKI & Dehidrasi</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* 1. Keperawatan */}
                  <div className="bg-indigo-50/40 dark:bg-indigo-500/5 border border-indigo-150 dark:border-indigo-500/10 rounded-2xl p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-black uppercase text-indigo-700 dark:text-indigo-400 tracking-wider">1. Keperawatan</span>
                      <span className="h-2 w-2 rounded-full bg-indigo-500"></span>
                    </div>
                    <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-650 dark:text-slate-300 leading-relaxed">
                      {allRecs.keperawatan.map((rec, idx) => (
                        <li key={idx}>{rec}</li>
                      ))}
                    </ul>
                  </div>

                  {/* 2. Diet & Gizi */}
                  <div className="bg-emerald-50/40 dark:bg-emerald-500/5 border border-emerald-150 dark:border-emerald-500/10 rounded-2xl p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-black uppercase text-emerald-700 dark:text-emerald-400 tracking-wider">2. Diet & Gizi</span>
                      <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
                    </div>
                    <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-650 dark:text-slate-300 leading-relaxed">
                      {allRecs.gizi.map((rec, idx) => (
                        <li key={idx}>{rec}</li>
                      ))}
                    </ul>
                  </div>

                  {/* 3. Radiologi */}
                  <div className="bg-sky-50/40 dark:bg-sky-500/5 border border-sky-150 dark:border-sky-500/10 rounded-2xl p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-black uppercase text-sky-700 dark:text-sky-400 tracking-wider">3. Radiologi</span>
                      <span className="h-2 w-2 rounded-full bg-sky-500"></span>
                    </div>
                    <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-650 dark:text-slate-300 leading-relaxed">
                      {allRecs.radiologi.map((rec, idx) => (
                        <li key={idx}>{rec}</li>
                      ))}
                    </ul>
                  </div>

                  {/* 4. Laboratorium */}
                  <div className="bg-purple-50/40 dark:bg-purple-500/5 border border-purple-150 dark:border-purple-500/10 rounded-2xl p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-black uppercase text-purple-700 dark:text-purple-400 tracking-wider">4. Laboratorium</span>
                      <span className="h-2 w-2 rounded-full bg-purple-500"></span>
                    </div>
                    <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-650 dark:text-slate-300 leading-relaxed">
                      {allRecs.laboratorium.map((rec, idx) => (
                        <li key={idx}>{rec}</li>
                      ))}
                    </ul>
                  </div>

                  {/* 5. Iklim & Lingkungan Pos */}
                  <div className="bg-amber-50/40 dark:bg-amber-500/5 border border-amber-150 dark:border-amber-500/10 rounded-2xl p-4 md:col-span-2">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-black uppercase text-amber-700 dark:text-amber-400 tracking-wider">5. Iklim & Pos Pemantauan</span>
                      <span className="h-2 w-2 rounded-full bg-amber-500"></span>
                    </div>
                    <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-650 dark:text-slate-300 leading-relaxed">
                      {allRecs.lingkungan.map((rec, idx) => (
                        <li key={idx}>{rec}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            );
          })()}

        </div>

        {/* Right Side: Emergency Alarms & Note logs (4 Cols) */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          
          {/* Active Emergency alarms list */}
          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm dark:shadow-2xl print:hidden">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-1.5">
              <AlertOctagon className="h-4.5 w-4.5 text-rose-500 animate-pulse" />
              Emergency Alarm Log
            </h3>

            <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
              {alarmLogs.length > 0 ? (
                alarmLogs.slice(0, 5).map(alarm => (
                  <div key={alarm.id} className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-[11px] text-rose-600 dark:text-rose-400">
                    <div className="flex justify-between font-bold">
                      <span>{alarm.type}</span>
                      <span>{alarm.timestamp}</span>
                    </div>
                    <p className="mt-1 font-semibold">{alarm.message}</p>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-xs text-slate-400 italic bg-slate-50 dark:bg-slate-900/30 rounded-xl border border-slate-150 dark:border-slate-850">
                  Tidak ada alarm kedaruratan aktif
                </div>
              )}
            </div>
          </div>

          {/* Clinician SOAP notes submission */}
          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm dark:shadow-2xl print:hidden">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-1.5">
              <FileText className="h-4.5 w-4.5 text-indigo-500 dark:text-indigo-400" />
              Rekomendasi SOAP Nakes
            </h3>

            <form onSubmit={handleSubmitNote} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Nama Nakes"
                  value={operatorName}
                  onChange={(e) => setOperatorName(e.target.value)}
                  className="bg-slate-50 dark:bg-[#0d131f] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none"
                  required
                />
                <input
                  type="text"
                  placeholder="Role (e.g. Dokter, Perawat)"
                  value={operatorRole}
                  onChange={(e) => setOperatorRole(e.target.value)}
                  className="bg-slate-50 dark:bg-[#0d131f] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none"
                  required
                />
              </div>
              <textarea
                placeholder="Tulis rekomendasi asuhan klinis (SOAP)..."
                rows={3}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#0d131f] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                required
              />
              <button
                type="submit"
                disabled={noteSubmitting}
                className="w-full py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {noteSubmitting ? (
                  <div className="h-3.5 w-3.5 border-2 border-t-transparent border-white rounded-full animate-spin"></div>
                ) : (
                  <>
                    <Send className="h-3 w-3" />
                    Kirim Catatan SOAP
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Notes Log / History */}
          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm dark:shadow-2xl print:bg-white print:border-slate-300 print:shadow-none">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Catatan Perkembangan Terintegrasi</h3>

            <div className="space-y-4 max-h-80 overflow-y-auto pr-1">
              {clinicalNotes.length > 0 ? (
                clinicalNotes.map(note => (
                  <div key={note.id} className="p-3 bg-slate-50 dark:bg-slate-900/40 border border-slate-150 dark:border-slate-850 rounded-2xl text-xs">
                    <div className="flex justify-between items-start mb-1 text-[10px]">
                      <span className="font-extrabold text-indigo-700 dark:text-indigo-400">{note.author_name} ({note.author_role})</span>
                      <span className="text-slate-400 font-semibold">{new Date(note.created_at).toLocaleDateString('id-ID')}</span>
                    </div>
                    <p className="text-slate-650 dark:text-slate-300 italic whitespace-pre-wrap">{note.note_text}</p>
                  </div>
                ))
              ) : (
                <div className="text-center py-10 text-xs text-slate-400 italic bg-slate-50 dark:bg-slate-900/30 rounded-2xl border border-slate-150 dark:border-slate-850">
                  Belum ada catatan SOAP dari nakes.
                </div>
              )}
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
