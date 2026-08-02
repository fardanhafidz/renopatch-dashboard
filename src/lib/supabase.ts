import { createClient } from '@supabase/supabase-js';

// Environment variables
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// Check if keys are active and valid
export const isRealSupabase = 
  !!supabaseUrl && 
  !!supabaseKey && 
  supabaseUrl !== 'your_supabase_project_url' && 
  supabaseKey !== 'your_supabase_anon_public_key' &&
  !supabaseKey.includes('sample_key');

// Initialize the real client if configured
const realSupabase = isRealSupabase ? createClient(supabaseUrl!, supabaseKey!) : null;

// Local Simulation Database Helper
const getLocalStorage = (key: string): any[] => {
  if (typeof window === 'undefined') return [];
  const val = localStorage.getItem(key);
  return val ? JSON.parse(val) : [];
};

const setLocalStorage = (key: string, data: any[]) => {
  if (typeof window !== 'undefined') {
    localStorage.setItem(key, JSON.stringify(data));
  }
};

// Real-time broadcast helper for simulation mode
let broadcastChannel: BroadcastChannel | null = null;
if (typeof window !== 'undefined') {
  broadcastChannel = new BroadcastChannel('renopatch_supabase_realtime_simulation');
}

function publishSimulationEvent(table: string, eventType: 'INSERT' | 'UPDATE' | 'DELETE', record: any) {
  if (broadcastChannel) {
    broadcastChannel.postMessage({
      table,
      eventType,
      new: record,
      old: eventType === 'UPDATE' || eventType === 'DELETE' ? { id: record.id } : null
    });
  }
}

// Mock Query Builder
class MockQueryBuilder {
  private table: string;
  private filters: Array<(item: any) => boolean> = [];
  private sortField: string | null = null;
  private sortAscending = true;
  private limitCount: number | null = null;

  // Track pending write operations to support chaining
  private insertValues: any[] | null = null;
  private updateValues: any | null = null;
  private isDelete = false;

  constructor(table: string) {
    this.table = table;
  }

  private getData() {
    return getLocalStorage(`renopatch_${this.table}`);
  }

  private saveData(data: any[]) {
    setLocalStorage(`renopatch_${this.table}`, data);
  }

  select(columns?: string) {
    return this;
  }

  eq(field: string, value: any) {
    this.filters.push((item) => item[field] === value);
    return this;
  }

  order(field: string, { ascending = true } = {}) {
    this.sortField = field;
    this.sortAscending = ascending;
    return this;
  }

  limit(count: number) {
    this.limitCount = count;
    return this;
  }

  async single() {
    const res = await this.execute();
    return { data: res.data ? res.data[0] || null : null, error: res.error };
  }

  async execute(): Promise<any> {
    try {
      // 1. Handle Insert
      if (this.insertValues) {
        const currentData = this.getData();
        const recordsToInsert = this.insertValues.map((val) => {
          const id = val.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 11));
          const record = {
            id,
            created_at: new Date().toISOString(),
            recorded_at: new Date().toISOString(),
            ...val
          };
          return record;
        });

        const updatedData = [...currentData, ...recordsToInsert];
        this.saveData(updatedData);

        // Publish event for subscription
        recordsToInsert.forEach((rec) => {
          publishSimulationEvent(this.table, 'INSERT', rec);
        });

        this.insertValues = null; // reset

        const response: any = { data: recordsToInsert, error: null };
        // Attach fake single resolver
        response.single = async () => ({ data: recordsToInsert[0], error: null });
        return response;
      }

      // 2. Handle Update
      if (this.updateValues) {
        const currentData = this.getData();
        let updatedCount = 0;
        let lastUpdatedRecord: any = null;

        const updatedData = currentData.map((item) => {
          let matches = true;
          for (const filter of this.filters) {
            if (!filter(item)) {
              matches = false;
              break;
            }
          }

          if (matches) {
            updatedCount++;
            const updatedItem = { ...item, ...this.updateValues };
            lastUpdatedRecord = updatedItem;
            publishSimulationEvent(this.table, 'UPDATE', updatedItem);
            return updatedItem;
          }
          return item;
        });

        this.saveData(updatedData);
        this.updateValues = null; // reset

        return { data: lastUpdatedRecord, count: updatedCount, error: null };
      }

      // 3. Handle Delete
      if (this.isDelete) {
        const currentData = this.getData();
        const itemsToDelete: any[] = [];
        const updatedData = currentData.filter((item) => {
          let matches = true;
          for (const filter of this.filters) {
            if (!filter(item)) {
              matches = false;
              break;
            }
          }
          if (matches) {
            itemsToDelete.push(item);
            return false;
          }
          return true;
        });

        this.saveData(updatedData);

        itemsToDelete.forEach((item) => {
          publishSimulationEvent(this.table, 'DELETE', item);
        });

        this.isDelete = false; // reset

        return { data: itemsToDelete, error: null };
      }

      // 4. Handle Default Select
      let data = this.getData();

      // Apply filters
      for (const filter of this.filters) {
        data = data.filter(filter);
      }

      // Apply sorting
      if (this.sortField) {
        data.sort((a, b) => {
          const valA = a ? a[this.sortField!] : null;
          const valB = b ? b[this.sortField!] : null;
          if (valA === valB) return 0;
          if (valA === undefined || valA === null) return 1;
          if (valB === undefined || valB === null) return -1;
          
          const strA = String(valA);
          const strB = String(valB);
          return this.sortAscending ? strA.localeCompare(strB) : strB.localeCompare(strA);
        });
      }

      // Apply limit
      if (this.limitCount !== null) {
        data = data.slice(0, this.limitCount);
      }

      return { data, error: null };
    } catch (err: any) {
      return { data: null, error: { message: err.message } };
    }
  }

  // Thenable to allow direct await on the builder
  then(onfulfilled?: (value: any) => any, onrejected?: (reason: any) => any) {
    return this.execute().then(onfulfilled, onrejected);
  }

  insert(values: any[]) {
    this.insertValues = values;
    return this;
  }

  update(values: any) {
    this.updateValues = values;
    return this;
  }

  delete() {
    this.isDelete = true;
    return this;
  }
}

// Mock Realtime Channel Setup
class MockChannel {
  private name: string;
  private listeners: Array<{
    event: string;
    filter: { event: string; schema: string; table: string };
    callback: (payload: any) => void;
  }> = [];
  private handler: ((event: MessageEvent) => void) | null = null;

  constructor(name: string) {
    this.name = name;
  }

  on(event: string, filter: { event: string; schema: string; table: string }, callback: (payload: any) => void) {
    this.listeners.push({ event, filter, callback });
    return this;
  }

  subscribe(callback?: (status: string) => void) {
    if (typeof window === 'undefined') {
      if (callback) callback('SUBSCRIBED');
      return { unsubscribe: () => {} };
    }

    this.handler = (event: MessageEvent) => {
      const payload = event.data;
      this.listeners.forEach((listener) => {
        if (
          listener.filter.table === payload.table &&
          (listener.filter.event === '*' || listener.filter.event === payload.eventType)
        ) {
          listener.callback(payload);
        }
      });
    };

    if (broadcastChannel) {
      broadcastChannel.addEventListener('message', this.handler);
    }

    if (callback) {
      setTimeout(() => callback('SUBSCRIBED'), 50);
    }

    return {
      unsubscribe: () => {
        if (broadcastChannel && this.handler) {
          broadcastChannel.removeEventListener('message', this.handler);
        }
      }
    };
  }
}

// Mock Supabase Client API Wrapper
const mockSupabase = {
  from(table: string) {
    return new MockQueryBuilder(table);
  },
  channel(name: string) {
    return new MockChannel(name);
  }
};

// Export the selected client
export const supabase = isRealSupabase ? realSupabase! : mockSupabase;

// Utility functions to seed mock patients if database is empty (for demo ease)
export function checkAndSeedMockData() {
  if (typeof window === 'undefined') return;
  const key = 'renopatch_patients';
  const existing = localStorage.getItem(key);
  if (!existing || JSON.parse(existing).length === 0) {
    const dummyPatients = [
      {
        id: 'P001',
        full_name: 'Budi Santoso',
        age: 29,
        gender: 'Laki-laki',
        location: 'Kuta, Bali',
        is_online: true,
        created_at: new Date(Date.now() - 3600000 * 24).toISOString()
      },
      {
        id: 'P002',
        full_name: 'Maya Putri',
        age: 30,
        gender: 'Perempuan',
        location: 'Seminyak, Bali',
        is_online: true,
        created_at: new Date(Date.now() - 3600000 * 48).toISOString()
      },
      {
        id: 'P003',
        full_name: 'Made Wijaya',
        age: 52,
        gender: 'Laki-laki',
        location: 'Ubud, Bali',
        is_online: true,
        created_at: new Date(Date.now() - 3600000 * 12).toISOString()
      },
      {
        id: 'P004',
        full_name: 'Siti Rahma',
        age: 38,
        gender: 'Perempuan',
        location: 'Canggu, Bali',
        is_online: false,
        created_at: new Date(Date.now() - 3600000 * 36).toISOString()
      }
    ];
    localStorage.setItem(key, JSON.stringify(dummyPatients));

    // Seed some initial logs for the detail graph to look beautiful immediately
    const telemetryKey = 'renopatch_telemetry_logs';
    if (!localStorage.getItem(telemetryKey)) {
      const now = Date.now();
      const logs: any[] = [];
      
      // Budi Santoso (p1-sim-id) - Trending towards mild dehydration
      for (let i = 12; i >= 0; i--) {
        const time = new Date(now - i * 300000).toISOString(); // 5 min intervals
        const gsr = 58 - (12 - i) * 2; // Hydration falling from 58% to 34%
        const hr = 75 + (12 - i) * 2; // HR rising from 75 to 99
        const env_temp = 31 + (12 - i) * 0.4;
        
        const testData = {
          patient_id: 'P001',
          heart_rate: hr,
          spo2: 97 - (12 - i) % 2,
          skin_temp: parseFloat((36.4 + (12 - i) * 0.1).toFixed(1)),
          env_temp: parseFloat(env_temp.toFixed(1)),
          env_humidity: parseFloat((55 - (12 - i)).toFixed(1)),
          gsr_value: parseFloat(gsr.toFixed(1)),
          activity_level: i < 4 ? 'High' : 'Medium',
          battery_level: 89 - (12 - i),
          recorded_at: time
        };

        // Score calculation
        let score = 0;
        if (testData.gsr_value < 30) score += 30;
        else if (testData.gsr_value < 55) score += 15;
        if (testData.heart_rate > 100) score += 7;
        if (testData.env_temp > 33) score += 8;
        if (testData.activity_level === 'High' && testData.env_temp > 32) score += 15;
        
        let category = 'Low';
        if (score >= 70) category = 'High';
        else if (score >= 36) category = 'Moderate';

        logs.push({
          id: now - i * 300000,
          ...testData,
          takri_score: score,
          risk_category: category
        });
      }

      // Made Wijaya (p3-sim-id) - High Risk, Critical Heat Exhaustion
      for (let i = 6; i >= 0; i--) {
        const time = new Date(now - i * 300000).toISOString();
        const gsr = 28 - i; // Critically low hydration (22% to 28%)
        const hr = 118 + i; // High tachycardia
        const env_temp = 37.5;
        
        const testData = {
          patient_id: 'P003',
          heart_rate: hr,
          spo2: 91,
          skin_temp: 38.6,
          env_temp,
          env_humidity: 32,
          gsr_value: gsr,
          activity_level: 'High',
          battery_level: 65 - i,
          recorded_at: time
        };

        // Made is high risk
        const score = 30 + 15 + 8 + 10 + 15 + 15; // 93 score
        logs.push({
          id: now - i * 300000 + 1,
          ...testData,
          takri_score: score,
          risk_category: 'High'
        });
      }

      localStorage.setItem(telemetryKey, JSON.stringify(logs));
    }

    // Seed alarm logs if not present or less than 5 items
    const alarmKey = 'renopatch_alarm_logs';
    const existingAlarms = localStorage.getItem(alarmKey);
    if (!existingAlarms || JSON.parse(existingAlarms).length < 5) {
      const now = Date.now();
      const initialAlarms: AlarmLog[] = [
        {
          id: 'ALM-001',
          patient_id: 'P003',
          patient_name: 'Made Wijaya',
          risk_level: 'High',
          trigger_reason: 'Dehidrasi Ekstrem (GSR 22%) & Takikardia (HR 124 bpm)',
          heart_rate: 124,
          spo2: 91,
          gsr_value: 22,
          env_temp: 37.5,
          takri_score: 93,
          event_time: new Date(now - 10 * 60000).toISOString(),
          is_handled: false
        },
        {
          id: 'ALM-002',
          patient_id: 'P001',
          patient_name: 'Budi Santoso',
          risk_level: 'Moderate',
          trigger_reason: 'Tingkat Dehidrasi Sedang (GSR 34%) pada Suhu Panas (35.8°C)',
          heart_rate: 99,
          spo2: 96,
          gsr_value: 34,
          env_temp: 35.8,
          takri_score: 52,
          event_time: new Date(now - 25 * 60000).toISOString(),
          is_handled: false
        },
        {
          id: 'ALM-003',
          patient_id: 'P003',
          patient_name: 'Made Wijaya',
          risk_level: 'High',
          trigger_reason: 'Penurunan SpO₂ Kritis (90%) saat Latihan Lapangan Exertional',
          heart_rate: 135,
          spo2: 90,
          gsr_value: 19,
          env_temp: 38.2,
          takri_score: 98,
          event_time: new Date(now - 55 * 60000).toISOString(),
          is_handled: false
        },
        {
          id: 'ALM-004',
          patient_id: 'P002',
          patient_name: 'Siti Rahma',
          risk_level: 'Moderate',
          trigger_reason: 'Suhu Kulit Tinggi (38.8°C) pada Kelembapan Rendah',
          heart_rate: 104,
          spo2: 95,
          gsr_value: 39,
          env_temp: 36.1,
          takri_score: 61,
          event_time: new Date(now - 90 * 60000).toISOString(),
          is_handled: false
        },
        {
          id: 'ALM-005',
          patient_id: 'P001',
          patient_name: 'Budi Santoso',
          risk_level: 'Low',
          trigger_reason: 'Kenaikan Detak Jantung Ringan saat Aktivitas Sedang',
          heart_rate: 92,
          spo2: 97,
          gsr_value: 54,
          env_temp: 32.5,
          takri_score: 31,
          event_time: new Date(now - 140 * 60000).toISOString(),
          is_handled: true,
          handled_by: 'Dr. Renopatch',
          handled_at: new Date(now - 110 * 60000).toISOString(),
          notes: 'Diberikan minum air mineral 300ml, kondisi stabil.'
        },
        {
          id: 'ALM-006',
          patient_id: 'P002',
          patient_name: 'Siti Rahma',
          risk_level: 'Low',
          trigger_reason: 'Aktivitas Tinggi pada Cuaca Panas Terik',
          heart_rate: 88,
          spo2: 98,
          gsr_value: 62,
          env_temp: 33.2,
          takri_score: 28,
          event_time: new Date(now - 180 * 60000).toISOString(),
          is_handled: true,
          handled_by: 'Dr. Renopatch',
          handled_at: new Date(now - 160 * 60000).toISOString(),
          notes: 'Pasien disarankan istirahat di area berteduh dan diberikan suplemen rehidrasi.'
        },
        {
          id: 'ALM-007',
          patient_id: 'P003',
          patient_name: 'Made Wijaya',
          risk_level: 'High',
          trigger_reason: 'Lonjakan Suhu Kulit (39.1°C) - Risiko Heatstroke',
          heart_rate: 128,
          spo2: 92,
          gsr_value: 21,
          env_temp: 37.9,
          takri_score: 95,
          event_time: new Date(now - 240 * 60000).toISOString(),
          is_handled: true,
          handled_by: 'Dr. Renopatch',
          handled_at: new Date(now - 200 * 60000).toISOString(),
          notes: 'Evakuasi medis ke Posko Utama, dilakukan pendinginan kompres es.'
        },
        {
          id: 'ALM-008',
          patient_id: 'P001',
          patient_name: 'Budi Santoso',
          risk_level: 'Moderate',
          trigger_reason: 'Penurunan Nilai Konduktansi Kulit GSR (31%)',
          heart_rate: 98,
          spo2: 95,
          gsr_value: 31,
          env_temp: 34.0,
          takri_score: 56,
          event_time: new Date(now - 320 * 60000).toISOString(),
          is_handled: true,
          handled_by: 'Dr. Renopatch',
          handled_at: new Date(now - 290 * 60000).toISOString(),
          notes: 'Diberikan larutan elektrolit oral.'
        },
        {
          id: 'ALM-009',
          patient_id: 'P002',
          patient_name: 'Siti Rahma',
          risk_level: 'Low',
          trigger_reason: 'Peringatan Baterai Sensor Renopatch Rendah (15%)',
          heart_rate: 76,
          spo2: 99,
          gsr_value: 68,
          env_temp: 30.5,
          takri_score: 12,
          event_time: new Date(now - 400 * 60000).toISOString(),
          is_handled: true,
          handled_by: 'Tim Teknis IoT',
          handled_at: new Date(now - 380 * 60000).toISOString(),
          notes: 'Modul sensor diganti dengan unit cadangan terisi penuh.'
        },
        {
          id: 'ALM-0010',
          patient_id: 'P003',
          patient_name: 'Made Wijaya',
          risk_level: 'Moderate',
          trigger_reason: 'Takikardia Ringan (HR 108 bpm) saat Bekerja Lapangan',
          heart_rate: 108,
          spo2: 94,
          gsr_value: 40,
          env_temp: 33.8,
          takri_score: 48,
          event_time: new Date(now - 480 * 60000).toISOString(),
          is_handled: true,
          handled_by: 'Dr. Renopatch',
          handled_at: new Date(now - 450 * 60000).toISOString(),
          notes: 'Monitoring berkala, distabilkan dalam 20 menit.'
        }
      ];
      localStorage.setItem(alarmKey, JSON.stringify(initialAlarms));
    }
  }
}

export interface AlarmLog {
  id: string;
  patient_id: string;
  patient_name: string;
  risk_level: 'High' | 'Moderate' | 'Low';
  trigger_reason: string;
  heart_rate?: number;
  spo2?: number;
  gsr_value?: number;
  env_temp?: number;
  takri_score?: number;
  event_time: string;
  is_handled: boolean;
  handled_by?: string;
  handled_at?: string;
  notes?: string;
}
