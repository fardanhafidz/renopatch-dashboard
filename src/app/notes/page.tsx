'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import MqttSimulatorModal from '@/components/MqttSimulatorModal';
import { supabase, checkAndSeedMockData } from '@/lib/supabase';
import { 
  FileText, 
  Search, 
  Plus, 
  User, 
  Clock, 
  CheckCircle2, 
  Edit3, 
  Trash2, 
  X, 
  BookOpen 
} from 'lucide-react';

export interface DoctorNote {
  id: string;
  patient_id: string;
  patient_name: string;
  doctor_name: string;
  category: 'Rekomendasi Klinis' | 'Evaluasi Terapi' | 'Instruksi Pemantauan' | 'Catatan Khusus';
  content: string;
  created_at: string;
}

export default function DoctorNotesPage() {
  const router = useRouter();
  const [operatorName, setOperatorName] = useState('Dr. Renopatch');

  const [notes, setNotes] = useState<DoctorNote[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  // Modal Add / Edit Note
  const [showModal, setShowModal] = useState(false);
  const [editingNote, setEditingNote] = useState<DoctorNote | null>(null);
  const [formData, setFormData] = useState({
    patient_id: 'P001',
    patient_name: 'Budi Santoso',
    category: 'Rekomendasi Klinis' as DoctorNote['category'],
    content: ''
  });

  const dummyPatientsList = [
    { id: 'P001', name: 'Budi Santoso' },
    { id: 'P002', name: 'Siti Rahma' },
    { id: 'P003', name: 'Made Wijaya' }
  ];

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
    loadNotes();
  }, []);

  const loadNotes = async () => {
    try {
      const { data, error } = await supabase
        .from('clinical_notes')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data && data.length > 0) {
        const mapped = data.map((n: any) => ({
          id: n.id,
          patient_id: n.patient_id,
          patient_name: n.patient_name || (dummyPatientsList.find(p => p.id === n.patient_id)?.name || 'Pasien'),
          doctor_name: n.author_name || 'Dr. Renopatch',
          category: n.category || 'Rekomendasi Klinis',
          content: n.note_text,
          created_at: n.created_at
        }));
        setNotes(mapped as DoctorNote[]);
        return;
      }
    } catch (e) {
      console.warn('Real Supabase clinical_notes read notice');
    }

    checkAndSeedMockData();
    const notesKey = 'renopatch_doctor_notes';
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(notesKey);
      if (stored) {
        setNotes(JSON.parse(stored));
      } else {
        const initialNotes: DoctorNote[] = [
          {
            id: 'NOTE-001',
            patient_id: 'P003',
            patient_name: 'Made Wijaya',
            doctor_name: 'Dr. Renopatch',
            category: 'Rekomendasi Klinis',
            content: 'Pasien mengalami dehidrasi berat pada suhu lingkungan panas (37.5°C). Disarankan istirahat total, pendinginan kompres, serta berikan infus cairan NaCl 0.9% 500ml.',
            created_at: new Date(Date.now() - 30 * 60000).toISOString()
          },
          {
            id: 'NOTE-002',
            patient_id: 'P001',
            patient_name: 'Budi Santoso',
            doctor_name: 'Dr. Renopatch',
            category: 'Instruksi Pemantauan',
            content: 'Pemantauan indeks GSR berkala tiap 15 menit. Apabila nilai GSR terus di bawah 35%, segera instruksikan pasien minum 500ml oralit.',
            created_at: new Date(Date.now() - 120 * 60000).toISOString()
          },
          {
            id: 'NOTE-003',
            patient_id: 'P002',
            patient_name: 'Siti Rahma',
            doctor_name: 'Dr. Renopatch',
            category: 'Evaluasi Terapi',
            content: 'Status hidrasi stabil pasca aktivitas outdoor. Pasien dapat melanjutkan pemantauan mandiri dengan perangkat patch.',
            created_at: new Date(Date.now() - 360 * 60000).toISOString()
          }
        ];
        localStorage.setItem(notesKey, JSON.stringify(initialNotes));
        setNotes(initialNotes);
      }
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.content.trim()) {
      alert('Isi catatan dokter tidak boleh kosong!');
      return;
    }

    try {
      if (editingNote) {
        await supabase
          .from('clinical_notes')
          .update({
            patient_id: formData.patient_id,
            patient_name: formData.patient_name,
            category: formData.category,
            note_text: formData.content,
            author_name: operatorName
          })
          .eq('id', editingNote.id);
      } else {
        await supabase
          .from('clinical_notes')
          .insert([{
            patient_id: formData.patient_id,
            patient_name: formData.patient_name,
            author_name: operatorName,
            author_role: 'Dokter Spesialis',
            category: formData.category,
            note_text: formData.content,
            created_at: new Date().toISOString()
          }]);
      }
    } catch (err) {
      console.warn('Real Supabase update fallback');
    }

    // Local state fallback
    const notesKey = 'renopatch_doctor_notes';
    let updatedNotes: DoctorNote[] = [];

    if (editingNote) {
      updatedNotes = notes.map(n => {
        if (n.id === editingNote.id) {
          return {
            ...n,
            patient_id: formData.patient_id,
            patient_name: formData.patient_name,
            category: formData.category,
            content: formData.content,
            doctor_name: operatorName
          };
        }
        return n;
      });
    } else {
      const newEntry: DoctorNote = {
        id: `NOTE-00${notes.length + 1}`,
        patient_id: formData.patient_id,
        patient_name: formData.patient_name,
        doctor_name: operatorName,
        category: formData.category,
        content: formData.content,
        created_at: new Date().toISOString()
      };
      updatedNotes = [newEntry, ...notes];
    }

    localStorage.setItem(notesKey, JSON.stringify(updatedNotes));
    loadNotes();
    closeModal();
  };

  const handleDeleteNote = async (id: string) => {
    if (confirm('Apakah Anda yakin ingin menghapus catatan medis ini?')) {
      try {
        await supabase.from('clinical_notes').delete().eq('id', id);
      } catch (err) {
        console.warn('Real Supabase delete fallback');
      }

      const updated = notes.filter(n => n.id !== id);
      localStorage.setItem('renopatch_doctor_notes', JSON.stringify(updated));
      loadNotes();
    }
  };

  const openAddModal = () => {
    setEditingNote(null);
    setFormData({
      patient_id: 'P001',
      patient_name: 'Budi Santoso',
      category: 'Rekomendasi Klinis',
      content: ''
    });
    setShowModal(true);
  };

  const openEditModal = (note: DoctorNote) => {
    setEditingNote(note);
    setFormData({
      patient_id: note.patient_id,
      patient_name: note.patient_name,
      category: note.category,
      content: note.content
    });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingNote(null);
  };

  // Filter logic
  const filteredNotes = notes.filter(n => {
    const q = searchQuery.toLowerCase().trim();
    if (q !== '') {
      const matchPatient = n.patient_name.toLowerCase().includes(q) || n.patient_id.toLowerCase().includes(q);
      const matchDoc = n.doctor_name.toLowerCase().includes(q);
      const matchContent = n.content.toLowerCase().includes(q);
      if (!matchPatient && !matchDoc && !matchContent) return false;
    }

    if (selectedCategory !== 'ALL' && n.category !== selectedCategory) return false;

    return true;
  });

  const [showMqttSimulator, setShowMqttSimulator] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gradient-to-tr dark:from-[#060814] dark:via-[#090D16] dark:to-[#121A2E] text-slate-800 dark:text-white font-sans flex flex-col md:flex-row">
      
      {/* Sidebar Component */}
      <Sidebar onOpenMqttSimulator={() => setShowMqttSimulator(true)} />

      <MqttSimulatorModal
        isOpen={showMqttSimulator}
        onClose={() => setShowMqttSimulator(false)}
      />

      {/* Main Content View */}
      <main className="flex-1 py-8 px-4 sm:px-6 lg:px-8 overflow-y-auto">
        
        {/* Top Banner Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 pb-4 border-b border-slate-200 dark:border-[#1E293B] gap-4">
          <div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              Catatan & Rekomendasi Dokter
              <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-blue-500/10 text-blue-500 border border-blue-500/30">REKAM MEDIS</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold mt-0.5">
              Dokumentasi klinis, petunjuk instruksi terapi, dan evaluasi medis pengguna
            </p>
          </div>

          <button
            onClick={openAddModal}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#0066FF] hover:bg-blue-700 text-white transition cursor-pointer shadow-md shadow-blue-600/20"
          >
            <Plus className="h-4 w-4" />
            <span>+ Tambah Catatan Medis</span>
          </button>
        </div>

        {/* Counter Glances */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-8">
          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 block">Total Catatan Medis</span>
            <strong className="text-2xl font-black text-slate-900 dark:text-white block mt-1">{notes.length} Catatan</strong>
          </div>

          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 block">Rekomendasi Klinis</span>
            <strong className="text-2xl font-black text-indigo-600 dark:text-indigo-400 block mt-1">
              {notes.filter(n => n.category === 'Rekomendasi Klinis').length} Berkas
            </strong>
          </div>

          <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 block">Dokter Penanggung Jawab</span>
            <strong className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 block mt-1">
              {operatorName}
            </strong>
          </div>
        </div>

        {/* Notes Workspace */}
        <div className="bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
          
          {/* Controls */}
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div className="relative flex-1 md:w-80">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Cari nama pasien, dokter, isi catatan..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#0d131f] border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 transition"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-400">Kategori:</span>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="bg-slate-50 dark:bg-[#0d131f] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                <option value="ALL">Semua Kategori</option>
                <option value="Rekomendasi Klinis">Rekomendasi Klinis</option>
                <option value="Evaluasi Terapi">Evaluasi Terapi</option>
                <option value="Instruksi Pemantauan">Instruksi Pemantauan</option>
                <option value="Catatan Khusus">Catatan Khusus</option>
              </select>
            </div>
          </div>

          {/* Cards List View */}
          {filteredNotes.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredNotes.map((note) => {
                const formattedDate = new Date(note.created_at).toLocaleString('id-ID', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                });

                return (
                  <div 
                    key={note.id}
                    className="bg-slate-50/70 dark:bg-[#0d131f]/80 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:border-blue-500/50 transition flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                          <div className="h-8 w-8 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500 font-bold text-xs">
                            <User className="h-4 w-4" />
                          </div>
                          <div>
                            <h4 className="font-bold text-slate-900 dark:text-white text-sm">{note.patient_name}</h4>
                            <span className="text-[10px] text-indigo-500 font-semibold">{note.patient_id}</span>
                          </div>
                        </div>

                        <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                          {note.category}
                        </span>
                      </div>

                      <p className="text-xs text-slate-700 dark:text-slate-300 font-medium leading-relaxed my-3 bg-white dark:bg-[#111827] p-3 rounded-xl border border-slate-200/60 dark:border-slate-800">
                        "{note.content}"
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-200/60 dark:border-slate-850 flex items-center justify-between text-[11px] text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3 w-3" />
                        <span>{formattedDate} • {note.doctor_name}</span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEditModal(note)}
                          className="p-1.5 rounded-lg bg-slate-200/60 dark:bg-slate-800 hover:bg-amber-500 hover:text-white transition cursor-pointer"
                          title="Edit Catatan Medis"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteNote(note.id)}
                          className="p-1.5 rounded-lg bg-slate-200/60 dark:bg-slate-800 hover:bg-rose-500 hover:text-white transition cursor-pointer"
                          title="Hapus Catatan Medis"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-16">
              <BookOpen className="h-10 w-10 text-slate-400 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">Tidak Ada Catatan Medis</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto mt-1">
                Belum ada catatan dokter atau rekomendasi medis yang sesuai dengan pencarian Anda.
              </p>
            </div>
          )}
        </div>
      </main>

      {/* Modal Add/Edit Doctor Note */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveNote} className="bg-white dark:bg-[#0d131f] border border-slate-200 dark:border-slate-800 w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-blue-500" />
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {editingNote ? 'Edit Catatan Medis' : 'Tambah Catatan Dokter Baru'}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">Pilih Pasien Target:</label>
                <select
                  value={formData.patient_id}
                  onChange={(e) => {
                    const sel = dummyPatientsList.find(p => p.id === e.target.value);
                    if (sel) {
                      setFormData(prev => ({ ...prev, patient_id: sel.id, patient_name: sel.name }));
                    }
                  }}
                  className="w-full bg-slate-50 dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-blue-500"
                >
                  {dummyPatientsList.map(p => (
                    <option key={p.id} value={p.id}>{p.name} ({p.id})</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">Kategori Catatan Medis:</label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData(prev => ({ ...prev, category: e.target.value as any }))}
                  className="w-full bg-slate-50 dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-blue-500"
                >
                  <option value="Rekomendasi Klinis">Rekomendasi Klinis</option>
                  <option value="Evaluasi Terapi">Evaluasi Terapi</option>
                  <option value="Instruksi Pemantauan">Instruksi Pemantauan</option>
                  <option value="Catatan Khusus">Catatan Khusus</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">Isi Catatan Medis Dokter:</label>
                <textarea
                  rows={4}
                  value={formData.content}
                  onChange={(e) => setFormData(prev => ({ ...prev, content: e.target.value }))}
                  placeholder="Tuliskan rekomendasi tindakan medis, petunjuk instruksi, atau catatan kondisi pasien..."
                  className="w-full bg-slate-50 dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-blue-500 transition"
                ></textarea>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={closeModal}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-[#0066FF] text-white font-bold text-xs hover:bg-blue-700 transition cursor-pointer shadow-md shadow-blue-600/20"
              >
                {editingNote ? 'Simpan Perubahan' : 'Tambah Catatan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
