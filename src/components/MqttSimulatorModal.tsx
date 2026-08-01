'use client';

import React, { useState } from 'react';
import { mqttService, DEFAULT_MQTT_BROKER } from '@/lib/mqttService';
import { Radio, X, Send } from 'lucide-react';

interface MqttSimulatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  patients?: Array<{ id: string; full_name: string; location: string }>;
  onPublished?: () => void;
}

export default function MqttSimulatorModal({
  isOpen,
  onClose,
  patients = [
    { id: 'P001', full_name: 'Budi Santoso', location: 'Pos Lapangan A' },
    { id: 'P002', full_name: 'Siti Rahma', location: 'Canggu, Bali' },
    { id: 'P003', full_name: 'Made Wijaya', location: 'Pos Kuta 1' }
  ],
  onPublished
}: MqttSimulatorModalProps) {
  const [selectedPatientForSim, setSelectedPatientForSim] = useState(patients[0]?.id || 'P001');
  const [simData, setSimData] = useState({
    heart_rate: 85,
    spo2: 97,
    skin_temp: 36.6,
    env_temp: 32.5,
    env_humidity: 55,
    gsr_value: 45,
    activity_level: 'Medium',
    battery_level: 88,
  });

  if (!isOpen) return null;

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
    if (onPublished) onPublished();
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-end">
      <div className="bg-white dark:bg-[#0d131f] border-l border-slate-200 dark:border-slate-800 w-full max-w-lg h-full p-6 overflow-y-auto shadow-2xl flex flex-col justify-between">
        <div>
          <div className="flex justify-between items-center pb-4 mb-5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Radio className="h-5 w-5 text-teal-500" />
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">MQTT Payload Simulator</h3>
            </div>
            <button
              onClick={onClose}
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
                  type="range" min="20" max="45" step="0.5" value={simData.env_temp}
                  onChange={(e) => setSimData(prev => ({ ...prev, env_temp: parseFloat(e.target.value) }))}
                  className="w-full accent-teal-500 h-1.5 rounded-lg cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between font-semibold mb-1">
                  <span className="text-slate-500">Intensitas Aktivitas:</span>
                  <span className="text-slate-900 dark:text-white font-bold">{simData.activity_level}</span>
                </div>
                <select
                  value={simData.activity_level}
                  onChange={(e) => setSimData(prev => ({ ...prev, activity_level: e.target.value }))}
                  className="w-full bg-slate-50 dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-slate-900 dark:text-white font-semibold"
                >
                  <option value="Low">Low (Istirahat/Duduk)</option>
                  <option value="Medium">Medium (Berjalan/Aktivitas Sedang)</option>
                  <option value="High">High (Lari/Latihan Lapangan Berat)</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer Action Button */}
        <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            Tutup
          </button>

          <button
            onClick={handlePublishMqttPayload}
            className="flex-1 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs transition flex items-center justify-center gap-1.5 shadow-md shadow-teal-600/20 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Kirim Payload MQTT</span>
          </button>
        </div>
      </div>
    </div>
  );
}
