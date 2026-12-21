import React, { useState } from 'react';
import { ShieldCheck, ChevronDown, Clock, Key, Sun, Moon } from 'lucide-react';

function MailCraftLogo() {
  return (
    <svg
      width="36"
      height="36"
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="flex-shrink-0 drop-shadow-sm"
      aria-label="MailCraft Nexora Logo"
    >
      <defs>
        <linearGradient id="mcBrandGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="50%" stopColor="#0078d4" />
          <stop offset="100%" stopColor="#4f46e5" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill="url(#mcBrandGrad)" />
      <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="9.25" stroke="white" strokeOpacity="0.28" strokeWidth="1.5" />
      <path
        d="M8.5 13.5L18 19.75L27.5 13.5V23.5C27.5 24.6 26.6 25.5 25.5 25.5H10.5C9.4 25.5 8.5 24.6 8.5 23.5V13.5Z"
        fill="white"
        fillOpacity="0.96"
      />
      <path
        d="M9.6 10.75H26.4C27.0 10.75 27.3 11.45 26.8 11.8L18 17.65L9.2 11.8C8.7 11.45 9.0 10.75 9.6 10.75Z"
        fill="#BAE6FD"
      />
      <circle cx="28.5" cy="8.5" r="3.5" fill="#34D399" stroke="#0F172A" strokeOpacity="0.2" strokeWidth="1" />
    </svg>
  );
}

export default function SimpleNavbar({
  currentUser,
  allUsers = [],
  onSwitchUser,
  onOpenConnectModal,
  onOpenScheduled,
  scheduledCount = 0,
  isDark = false,
  onToggleTheme
}) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const isRealConnected = Boolean(currentUser?.outlook_connected && currentUser?.outlook_email);

  return (
    <header className="bg-gradient-to-r from-[#005a9e] via-[#0078d4] to-indigo-700 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950 text-white shadow-md border-b border-white/10 dark:border-slate-800 sticky top-0 z-40 px-3 sm:px-6 lg:px-8 py-2.5 backdrop-blur-md">
      <div className="max-w-[1400px] mx-auto flex flex-wrap items-center justify-between gap-2">
        {/* Custom Brand Logo & Title */}
        <div className="flex items-center space-x-3 min-w-0">
          <MailCraftLogo />
          <div className="min-w-0">
            <div className="flex items-center space-x-2">
              <span className="font-extrabold text-sm sm:text-base tracking-tight truncate">
                MailCraft <span className="font-medium text-sky-200">AI</span>
              </span>
              <span className="inline-flex items-center text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/40 text-emerald-100 tracking-wider flex-shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 mr-1 animate-pulse" />
                Nexora
              </span>
            </div>
            <p className="text-[11px] text-blue-100/90 hidden md:block">
              Nexora Voice EOD &amp; Outlook Dispatch
            </p>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center space-x-1.5 sm:space-x-2.5 flex-shrink-0">
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors"
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-blue-100" />}
            </button>
          )}

          {scheduledCount > 0 && (
            <button
              onClick={onOpenScheduled}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-semibold transition-colors"
            >
              <Clock className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
              <span>{scheduledCount} Scheduled</span>
            </button>
          )}

          <button
            onClick={onOpenConnectModal}
            className={`flex items-center space-x-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              isRealConnected
                ? 'bg-emerald-600/90 hover:bg-emerald-600 text-white shadow-sm border border-emerald-400/30'
                : 'bg-white text-[#0078d4] hover:bg-blue-50 shadow-sm'
            }`}
          >
            {isRealConnected ? (
              <>
                <ShieldCheck className="w-4 h-4 text-emerald-200" />
                <span className="truncate max-w-[120px] sm:max-w-[200px]">
                  {currentUser.outlook_email}
                </span>
              </>
            ) : (
              <>
                <Key className="w-3.5 h-3.5 text-[#0078d4]" />
                <span>Log In Outlook</span>
              </>
            )}
          </button>

          <div className="relative">
            <button
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="flex items-center space-x-2 p-1 pl-1.5 pr-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white border border-white/20 transition-colors"
            >
              <img
                src={currentUser?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80'}
                alt={currentUser?.name}
                className="w-6 h-6 rounded-md object-cover bg-white"
              />
              <span className="hidden md:inline font-semibold">{currentUser?.name || 'Althaf Syed'}</span>
              <ChevronDown className="w-3.5 h-3.5 text-blue-200" />
            </button>

            {dropdownOpen && (
              <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-2 z-50">
                <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800 text-xs">
                  <p className="font-bold text-slate-900 dark:text-white">{currentUser?.name}</p>
                  <p className="text-slate-500 dark:text-slate-400 truncate">{currentUser?.email}</p>
                  <p className="text-[11px] text-[#0078d4] dark:text-sky-400 font-semibold mt-0.5">{currentUser?.role}</p>
                </div>

                <div className="py-1">
                  <p className="px-4 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Switch Employee Profile
                  </p>
                  {allUsers.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => {
                        onSwitchUser(u.id);
                        setDropdownOpen(false);
                      }}
                      className={`w-full flex items-center space-x-2.5 px-4 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${
                        u.id === currentUser?.id ? 'text-[#0078d4] dark:text-sky-400 font-bold bg-blue-50/60 dark:bg-blue-950/40' : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <img src={u.avatar} alt={u.name} className="w-6 h-6 rounded-full object-cover" />
                      <div className="truncate">
                        <p className="truncate font-medium">{u.name}</p>
                        <p className="text-[10px] text-slate-400 truncate">{u.email}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
