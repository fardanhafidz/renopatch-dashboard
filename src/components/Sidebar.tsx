'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import ThemeToggle from '@/components/ThemeToggle';
import { Users, Bell, FileText, Radio, LogOut } from 'lucide-react';
import { AlarmLog } from '@/lib/supabase';

interface SidebarProps {
  onOpenMqttSimulator?: () => void;
}

export default function Sidebar({ onOpenMqttSimulator }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [operatorName, setOperatorName] = useState('Dr. Renopatch');
  const [unhandledAlarmCount, setUnhandledAlarmCount] = useState(0);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedUser = sessionStorage.getItem('nakes_username');
      if (savedUser) setOperatorName(savedUser);

      // Read unhandled alarms count
      const updateAlarmCount = () => {
        const storedAlarms: AlarmLog[] = JSON.parse(localStorage.getItem('renopatch_alarm_logs') || '[]');
        const unhandled = storedAlarms.filter(a => !a.is_handled).length;
        setUnhandledAlarmCount(unhandled);
      };

      updateAlarmCount();
      const interval = setInterval(updateAlarmCount, 3000);
      return () => clearInterval(interval);
    }
  }, []);

  const handleLogout = () => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('nakes_authenticated');
      sessionStorage.removeItem('nakes_username');
    }
    router.push('/');
  };

  const navItems = [
    {
      label: 'Dasbor Pengguna',
      href: '/dashboard',
      icon: Users,
    },
 {
      label: 'Catatan Dokter',
      href: '/notes',
      icon: FileText,
    },
    {
      label: 'Log Alarm',
      href: '/alarms',
      icon: Bell,
      badge: unhandledAlarmCount > 0 ? unhandledAlarmCount : undefined,
    },
  ];

  return (
    <aside className="w-full md:w-64 md:h-screen md:sticky md:top-0 bg-[#031530] text-slate-200 border-r border-[#09254d] p-5 flex flex-col justify-between shrink-0 overflow-y-auto z-30">
      <div>
        {/* Logo Brand */}
        <div className="flex items-center gap-3 mb-8">
          <img 
            src="/logo.jpeg" 
            alt="RENOPATCH-IP Logo" 
            className="h-10 w-10 rounded-xl object-cover shadow-lg shadow-blue-500/20"
          />
          <div>
            <h1 className="text-base font-extrabold tracking-tight text-white">RENOPATCH-IP</h1>
            <p className="text-[10px] text-blue-300/80 font-bold uppercase tracking-wider">Smart Health Ecosystem</p>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1.5 text-xs font-semibold">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href || (item.href === '/dashboard' && pathname.startsWith('/patient/'));

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition cursor-pointer text-left ${
                  isActive
                    ? 'bg-[#0066FF] text-white shadow-md shadow-blue-600/30 font-bold'
                    : 'text-slate-300 hover:bg-[#072147] hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-blue-400'}`} />
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="ml-auto px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-black">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Sidebar Footer */}
      <div className="pt-4 border-t border-[#09254d] space-y-3">
        {/* Simulator Payload MQTT (Di atas Profile User) */}
        {onOpenMqttSimulator && (
          <button
            onClick={onOpenMqttSimulator}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#092040] text-blue-300 hover:bg-[#0c2d5e] hover:text-white border border-[#0e2e5c] transition cursor-pointer text-left font-semibold text-xs shadow-sm"
          >
            <Radio className="h-4 w-4 text-blue-400" />
            <span>Simulator Payload MQTT</span>
          </button>
        )}

        {/* Profile User Box */}
        <div className="bg-[#061e40] border border-[#0c2d5e] rounded-xl p-3 text-slate-300">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300 font-semibold">{operatorName}</span>
            <ThemeToggle />
          </div>
        </div>

        <button 
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold bg-[#092040] hover:bg-rose-900/40 text-slate-300 hover:text-rose-300 border border-[#0e2e5c] transition cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Keluar Operator</span>
        </button>
      </div>
    </aside>
  );
}
