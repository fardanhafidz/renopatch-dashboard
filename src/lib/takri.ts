export interface TelemetryData {
  heart_rate: number;
  spo2: number;
  skin_temp: number;
  env_temp: number;
  env_humidity: number;
  gsr_value: number; // Hydration/EDA percentage (0 = extremely dehydrated/dry, 100 = fully hydrated/wet)
  activity_level: string; // 'Low' | 'Medium' | 'High'
}

export interface TakriResult {
  score: number;
  category: 'Low' | 'Moderate' | 'High';
  breakdown: {
    hydration: number;
    heartRate: number;
    spo2: number;
    skinTemp: number;
    envHeat: number;
    activityHeat: number;
  };
}

export function calculateTakriScore(data: TelemetryData): TakriResult {
  let hydrationPoints = 0;
  let heartRatePoints = 0;
  let spo2Points = 0;
  let skinTempPoints = 0;
  let envHeatPoints = 0;
  let activityHeatPoints = 0;

  // 1. Hydration Risk (GSR) - Max 30 points
  // Normal is higher hydration. Low GSR% means higher skin resistance/dryness (dehydrated).
  if (data.gsr_value < 30) {
    hydrationPoints = 30; // Severe dehydration risk
  } else if (data.gsr_value >= 30 && data.gsr_value < 55) {
    hydrationPoints = 15; // Moderate dehydration risk
  } else {
    hydrationPoints = 0;   // Normal hydration
  }

  // 2. Heart Rate Risk (HR) - Max 15 points
  if (data.heart_rate < 50 || data.heart_rate > 120) {
    heartRatePoints = 15; // Severe bradycardia/tachycardia
  } else if ((data.heart_rate >= 50 && data.heart_rate < 60) || (data.heart_rate > 100 && data.heart_rate <= 120)) {
    heartRatePoints = 7;  // Mild anomaly
  } else {
    heartRatePoints = 0;  // Normal HR
  }

  // 3. Oxygen Saturation Risk (SpO₂) - Max 15 points
  if (data.spo2 < 90) {
    spo2Points = 15; // Severe hypoxia
  } else if (data.spo2 >= 90 && data.spo2 < 95) {
    spo2Points = 8;  // Mild hypoxia
  } else {
    spo2Points = 0;  // Normal
  }

  // 4. Skin Temperature Risk - Max 10 points
  if (data.skin_temp < 35.0 || data.skin_temp > 38.5) {
    skinTempPoints = 10; // Severe fever or hypothermia
  } else if ((data.skin_temp >= 35.0 && data.skin_temp < 36.0) || (data.skin_temp > 37.5 && data.skin_temp <= 38.5)) {
    skinTempPoints = 5;  // Sub-clinical or mild fever/cold
  } else {
    skinTempPoints = 0;  // Normal 36.0 - 37.5
  }

  // 5. Environmental Heat Stress (Env Temp + Humidity) - Max 15 points
  if (data.env_temp > 38 && data.env_humidity < 40) {
    envHeatPoints = 15; // High temp + dry air, rapid fluid loss
  } else if (data.env_temp > 33) {
    envHeatPoints = 8;  // Elevated heat index
  } else {
    envHeatPoints = 0;
  }

  // 6. Activity + Heat Interaction - Max 15 points
  const activity = (data.activity_level || 'low').toLowerCase();
  if (activity === 'high' && data.env_temp > 32) {
    activityHeatPoints = 15; // Extreme exertional risk
  } else if (activity === 'high' || (activity === 'medium' && data.env_temp > 32)) {
    activityHeatPoints = 8;  // Moderate exertional risk
  } else {
    activityHeatPoints = 0;
  }

  const totalScore = Math.min(
    100,
    hydrationPoints + heartRatePoints + spo2Points + skinTempPoints + envHeatPoints + activityHeatPoints
  );

  let category: 'Low' | 'Moderate' | 'High' = 'Low';
  if (totalScore >= 70) {
    category = 'High';
  } else if (totalScore >= 36) {
    category = 'Moderate';
  }

  return {
    score: totalScore,
    category,
    breakdown: {
      hydration: hydrationPoints,
      heartRate: heartRatePoints,
      spo2: spo2Points,
      skinTemp: skinTempPoints,
      envHeat: envHeatPoints,
      activityHeat: activityHeatPoints,
    },
  };
}

export interface InterprofessionalRecommendations {
  nursing: string[];
  nutrition: string[];
  environmental: string[];
  lab: string[];
  radiology: string[];
}

export function getRecommendations(category: 'Low' | 'Moderate' | 'High'): InterprofessionalRecommendations {
  switch (category) {
    case 'High':
      return {
        nursing: [
          'Pasang jalur intravena (IV line) segera dan pantau fluid balance (input/output cairan) secara ketat per jam.',
          'Ukur tanda-tanda vital setiap 15-30 menit.',
          'Posisikan pasien tirah baring (bed rest) dan pasang kateter urine jika diperlukan untuk memantau produksi urine secara akurat.',
        ],
        nutrition: [
          'Hentikan asupan oral sementara (NPO/Puasa) jika ada risiko syok atau penurunan kesadaran, bersiap untuk nutrisi enteral/parenteral.',
          'Jika sadar penuh, berikan rehidrasi cairan elektrolit oral khusus di bawah pengawasan medis.',
        ],
        environmental: [
          'Pindahkan pasien segera ke ruang perawatan ber-AC (suhu 20-22°C) untuk menurunkan suhu tubuh.',
          'Gunakan pendinginan aktif (cooling blanket, kompres air hangat di lipat ketiak dan paha).',
        ],
        lab: [
          'Ambil sampel darah segera untuk pemeriksaan Elektrolit Lengkap (Na, K, Cl), Ureum, Kreatinin Serum, dan AGD (Analisa Gas Darah).',
          'Lakukan urinalisis lengkap cito (periksa berat jenis urine dan protein/mioglobin urine).',
        ],
        radiology: [
          'Lakukan USG Ginjal dan Saluran Kemih segera (cito) untuk menyingkirkan adanya obstruksi ginjal akut (post-renal AKI).',
          'Lakukan Foto Thorax jika dicurigai adanya overload cairan (edema paru akibat gagal ginjal akut).',
        ],
      };
    case 'Moderate':
      return {
        nursing: [
          'Pantau ketat asupan cairan oral (fluid intake tracker) dan ukur produksi urine setiap 4 jam.',
          'Ukur tanda-tanda vital dan suhu kulit pasien setiap 2 jam.',
          'Edukasi pasien untuk mengurangi gerakan aktif dan beristirahat.',
        ],
        nutrition: [
          'Berikan asupan cairan elektrolit (oral rehydration solution) sebanyak 500-1000 mL dalam 2 jam pertama.',
          'Batasi makanan tinggi garam/natrium sementara untuk menjaga keseimbangan elektrolit ginjal.',
        ],
        environmental: [
          'Pindahkan pasien ke area teduh dengan sirkulasi udara yang baik (gunakan kipas angin atau pendingin ruangan).',
          'Pastikan pasien melonggarkan pakaian medis / pakaian wearable.',
        ],
        lab: [
          'Jadwalkan pemeriksaan Kreatinin Serum dan Elektrolit dalam waktu 12 jam jika kondisi tidak membaik.',
          'Periksa berat jenis urine menggunakan dipstick secara mandiri/berkala.',
        ],
        radiology: [
          'Persiapkan opsi USG renal non-emergency jika laju filtrasi glomerulus (eGFR) menunjukkan tren penurunan.',
          'Tidak ada indikasi foto thorax darurat saat ini.',
        ],
      };
    case 'Low':
    default:
      return {
        nursing: [
          'Lanjutkan pemantauan standar berkala (tiap 8-12 jam).',
          'Edukasi pasien mengenai tanda awal dehidrasi (warna urine pekat, haus, pusing).',
        ],
        nutrition: [
          'Anjurkan hidrasi harian yang cukup (minimal 2-2.5 Liter air per hari).',
          'Pertahankan diet gizi seimbang.',
        ],
        environmental: [
          'Gunakan pakaian tipis dan menyerap keringat.',
          'Hindari paparan sinar matahari langsung dalam waktu yang terlalu lama.',
        ],
        lab: [
          'Lakukan pemeriksaan skrining rutin berkala sesuai jadwal normal (misal 1-3 bulan sekali).',
        ],
        radiology: [
          'Tidak diperlukan pemeriksaan radiologi pada status risiko rendah.',
        ],
      };
  }
}
