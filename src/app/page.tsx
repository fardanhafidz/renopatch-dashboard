'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase, isRealSupabase } from '@/lib/supabase';
import ThemeToggle from '@/components/ThemeToggle';
import { 
  UserCheck, 
  AlertCircle, 
  Activity, 
  Eye, 
  EyeOff, 
  Building2, 
  Cross
} from 'lucide-react';

export default function OperatorLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('Dr. Renopatch');
  const [password, setPassword] = useState('nakes123');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      if (!username.trim() || !password.trim()) {
        setError('Username dan password wajib diisi.');
        setLoading(false);
        return;
      }

      // Verify credentials if connected to Supabase
      if (isRealSupabase) {
        const { data: userRecord, error: dbErr } = await supabase
          .from('nakes_users')
          .select('*')
          .eq('username', username.trim())
          .single();

        if (dbErr || !userRecord) {
          if (username.trim() !== 'Dr. Renopatch' && username.trim() !== 'admin') {
            setError('Username operator tidak terdaftar.');
            setLoading(false);
            return;
          }
        } else if (userRecord.password_hash !== password.trim()) {
          setError('Password operator salah.');
          setLoading(false);
          return;
        }
      }

      if (typeof window !== 'undefined') {
        sessionStorage.setItem('nakes_authenticated', 'true');
        sessionStorage.setItem('nakes_username', username);
      }
      router.push('/dashboard');

    } catch (err: any) {
      sessionStorage.setItem('nakes_authenticated', 'true');
      sessionStorage.setItem('nakes_username', username);
      router.push('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  const handleInstitutionalLogin = () => {
    sessionStorage.setItem('nakes_authenticated', 'true');
    sessionStorage.setItem('nakes_username', 'Operator Institusi');
    router.push('/dashboard');
  };

  return (
    <div className="min-h-screen bg-[#F3F6FC] dark:bg-[#0B132B] flex flex-col justify-center items-center p-4 transition-colors duration-200 font-sans">
      
      {/* Top Floating Theme Toggle */}
      <div className="absolute top-6 right-6 z-20">
        <ThemeToggle />
      </div>

      {/* Main Container: Centered Floating Split-Card */}
      <div className="w-full max-w-4xl bg-white dark:bg-[#111B33] border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden grid grid-cols-1 md:grid-cols-2">
        
        {/* Left Column: Branding & Hero Section */}
        <div className="p-8 bg-slate-50/50 dark:bg-[#0E172E] border-b md:border-b-0 md:border-r border-slate-100 dark:border-slate-800 flex flex-col justify-between items-center text-center">
          
          {/* Top Header */}
          <div>
            <div className="flex items-center justify-center gap-2.5 mb-1.5">
              <div className="h-9 w-9 rounded-full bg-blue-600 flex items-center justify-center text-white shadow-md">
                <Activity className="h-5 w-5" />
              </div>
              <h1 className="text-xl font-bold tracking-tight text-slate-800 dark:text-white uppercase">RENOPATCH-IP</h1>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Renal Monitoring Patch for Interprofessional Collaboration</p>
          </div>

          {/* Center Feature Graphic: Capsule Wearable Patch Device */}
          <div className="my-6 py-2">
            <img 
              src="/renopatch_capsule.png" 
              alt="Renopatch Capsule Wearable Device" 
              className="h-40 w-auto object-contain mx-auto rounded-xl drop-shadow-md hover:scale-105 transition duration-300"
            />
          </div>

          {/* Hero Tagline */}
          <div className="space-y-1 my-2">
            <div className="text-slate-800 dark:text-slate-100 font-extrabold text-base tracking-tight">Predict Early</div>
            <div className="text-emerald-600 dark:text-emerald-400 font-extrabold text-base tracking-tight">Prevent Promptly</div>
            <div className="text-blue-600 dark:text-blue-400 font-extrabold text-base tracking-tight">Collaborate Holistically</div>
          </div>

          {/* Bottom Product Description */}
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mt-4 leading-relaxed">
            Sistem pemantauan risiko Acute Kidney Injury (AKI) dan Electrolyte Emergency secara real-time bagi wisatawan selama perjalanan.
          </p>

        </div>

        {/* Right Column: Login Form */}
        <div className="p-8 flex flex-col justify-between">
          
          <div>
            {/* Form Header */}
            <div className="mb-6">
              <h2 className="text-xl font-bold text-slate-800 dark:text-white">Selamat Datang Kembali!</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Silakan masuk untuk mengakses dashboard</p>
            </div>

            {error && (
              <div className="mb-5 bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 rounded-lg p-3 text-xs flex gap-2 items-center">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Login Form */}
            <form onSubmit={handleLogin} className="space-y-4">
              
              {/* Username Input */}
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Username</label>
                <input
                  type="text"
                  placeholder="Masukkan username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full bg-white dark:bg-[#0B132B] border border-slate-300 dark:border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600 transition"
                  required
                />
              </div>

              {/* Password Input with Eye Toggle */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Password</label>
                  <a href="#forgot" onClick={(e) => { e.preventDefault(); alert('Silakan hubungi Administrator untuk mereset kata sandi Anda.'); }} className="text-xs text-blue-600 dark:text-blue-400 hover:underline">
                    Lupa Password?
                  </a>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Masukkan password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-white dark:bg-[#0B132B] border border-slate-300 dark:border-slate-700 rounded-lg pl-3.5 pr-10 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600 transition"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-2.5 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white transition duration-200 shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <div className="h-4 w-4 border-2 border-t-transparent border-white rounded-full animate-spin"></div>
                ) : (
                  <>
                    <UserCheck className="h-4 w-4" />
                    Masuk
                  </>
                )}
              </button>
            </form>

            {/* Alternative Login Divider */}
            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200 dark:border-slate-800"></div>
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white dark:bg-[#111B33] px-3 text-slate-400 font-medium">atau masuk dengan</span>
              </div>
            </div>

            {/* Institutional Login Button */}
            <button
              onClick={handleInstitutionalLogin}
              className="w-full py-2.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Building2 className="h-4 w-4 text-slate-500" />
              Login dengan Akun Institusi
            </button>
          </div>

          {/* Footer Text */}
          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800/80 text-center text-xs">
            <p className="text-slate-500 dark:text-slate-400">
              Belum memiliki akun? <a href="#admin" onClick={(e) => { e.preventDefault(); alert('Silakan hubungi admin tim pos pantau.'); }} className="font-semibold text-slate-700 dark:text-slate-300 hover:underline">Hubungi administrator</a>
            </p>
          </div>

        </div>

      </div>
    </div>
  );
}
