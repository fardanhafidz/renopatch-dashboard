// Supabase Edge Function: process-telemetry
// Follows Deno / Supabase Edge Runtime standard

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// CORS Headers for HTTP requests
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// TAKRI Score Calculation Function in Edge Environment
function calculateTakriScore(input: {
  heart_rate: number;
  spo2: number;
  skin_temp: number;
  env_temp: number;
  env_humidity: number;
  gsr_value: number;
  activity_level: string;
}) {
  let score = 0;

  // 1. GSR Hydration Index (0-100%) - Primary Weight
  if (input.gsr_value < 30) score += 30;
  else if (input.gsr_value < 45) score += 20;
  else if (input.gsr_value < 60) score += 10;

  // 2. Heart Rate (bpm)
  if (input.heart_rate > 120) score += 15;
  else if (input.heart_rate > 100) score += 10;
  else if (input.heart_rate > 90) score += 5;

  // 3. Ambient & Skin Thermal Stress
  if (input.env_temp > 36.0) score += 15;
  else if (input.env_temp > 33.0) score += 10;

  if (input.skin_temp > 38.0) score += 10;

  // 4. Physical Activity Multiplier
  if (input.activity_level === 'High' && input.env_temp > 32.0) {
    score += 15;
  }

  // 5. SpO2 Oxygen Saturation
  if (input.spo2 < 93) score += 10;

  const finalScore = Math.min(100, Math.max(0, score));

  let category = 'Low Risk';
  if (finalScore >= 70) category = 'HIGH RISK';
  else if (finalScore >= 36) category = 'Moderate Risk';

  return { score: finalScore, category };
}

serve(async (req) => {
  // Handle CORS Preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // 1. Parse JSON Payload from ESP32 or EMQX Webhook Action
    const payload = await req.json();
    console.log('[Edge Function] Incoming payload:', payload);

    const patient_id = payload.patient_id || payload.device_id || 'P001';
    const heart_rate = Number(payload.heart_rate || 75);
    const spo2 = Number(payload.spo2 || 98);
    const skin_temp = Number(payload.skin_temp || 36.5);
    const env_temp = Number(payload.env_temp || 30.0);
    const env_humidity = Number(payload.env_humidity || 50);
    const gsr_value = Number(payload.gsr_value || 60);
    const activity_level = payload.activity_level || 'Medium';
    const battery_level = Number(payload.battery_level || 90);

    // 2. Compute TAKRI Score inside Edge Server
    const { score, category } = calculateTakriScore({
      heart_rate,
      spo2,
      skin_temp,
      env_temp,
      env_humidity,
      gsr_value,
      activity_level,
    });

    // 3. Connect to Supabase DB using Service Role / Anon Client
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const supabase = createClient(supabaseUrl, supabaseKey);

    // 4. Save Telemetry Log to Database
    const { data, error: dbErr } = await supabase
      .from('telemetry_logs')
      .insert([
        {
          patient_id,
          heart_rate,
          spo2,
          skin_temp,
          env_temp,
          env_humidity,
          gsr_value,
          activity_level,
          takri_score: score,
          risk_category: category,
          battery_level,
          recorded_at: new Date().toISOString(),
        }
      ])
      .select();

    if (dbErr) throw dbErr;

    // 5. Update patient online status
    await supabase.from('patients').update({ is_online: true }).eq('id', patient_id);

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Telemetry logged & TAKRI score computed at Edge!',
        patient_id,
        takri_score: score,
        risk_category: category,
        inserted_record: data,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );

  } catch (err: any) {
    console.error('[Edge Function Error]:', err.message);
    return new Response(
      JSON.stringify({ success: false, error: err.message }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      }
    );
  }
});
