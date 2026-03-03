import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  Calendar, 
  User, 
  LogOut, 
  Plus, 
  CheckCircle2, 
  XCircle, 
  Clock,
  ShieldCheck,
  Users,
  Briefcase,
  Download,
  Trash2,
  RotateCcw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format, differenceInBusinessDays, parseISO } from 'date-fns';
import { cn } from './lib/utils';

type Role = 'admin' | 'analyst';
type LeaveStatus = 'pending' | 'approved' | 'rejected';
type LeaveType = 'VL' | 'SL';

interface UserData {
  id: number;
  email: string;
  nickname: string;
  role: Role;
  vl_credits: number;
  sl_credits: number;
}

interface LeaveRequest {
  id: number;
  user_id: number;
  user_email?: string;
  type: LeaveType;
  start_date: string;
  end_date: string;
  days: number;
  reason: string;
  status: LeaveStatus;
  created_at: string;
}

export default function App() {
  const [user, setUser] = useState<UserData | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'));
  const [isLogin, setIsLogin] = useState(true);
  const [isReset, setIsReset] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [tempPassword, setTempPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [teamUsers, setTeamUsers] = useState<UserData[]>([]);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [editingUser, setEditingUser] = useState<UserData | null>(null);
  const [editingDetails, setEditingDetails] = useState<UserData | null>(null);
  const [deletingUser, setDeletingUser] = useState<UserData | null>(null);
  const [deletingRequest, setDeletingRequest] = useState<LeaveRequest | null>(null);
  const [resettingRequest, setResettingRequest] = useState<LeaveRequest | null>(null);
  const [resetInfo, setResetInfo] = useState<{ email: string, pass: string } | null>(null);

  useEffect(() => {
    if (token) {
      fetchUserData();
      fetchRequests();
      if (user?.role === 'admin') {
        fetchTeamUsers();
      }
    }
  }, [token, user?.role]);

  const fetchTeamUsers = async () => {
    try {
      const res = await fetch('/api/admin/users', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setTeamUsers(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchUserData = async () => {
    try {
      const res = await fetch('/api/me', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data);
      } else {
        handleLogout();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchRequests = async () => {
    try {
      const endpoint = user?.role === 'admin' ? '/api/admin/requests' : '/api/leave/my';
      const res = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setRequests(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      if (isReset) {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, tempPassword, newPassword })
        });
        const data = await res.json();
        if (res.ok) {
          setIsReset(false);
          setIsLogin(true);
          setError('Password updated! Please login with your new password.');
        } else {
          setError(data.error || 'Reset failed');
        }
        return;
      }

      const endpoint = isLogin ? '/api/login' : '/api/signup';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, nickname })
      });
      const data = await res.json();
      if (res.ok) {
        if (isLogin) {
          localStorage.setItem('token', data.token);
          setToken(data.token);
          setUser(data.user);
        } else {
          setIsLogin(true);
          setError('Account created! Please login.');
        }
      } else {
        setError(data.error || 'Something went wrong');
      }
    } catch (err) {
      setError('Connection failed');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
  };

  const submitLeave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const start = formData.get('start_date') as string;
    const end = formData.get('end_date') as string;
    const type = formData.get('type') as LeaveType;
    const reason = formData.get('reason') as string;

    const days = differenceInBusinessDays(parseISO(end), parseISO(start)) + 1;

    if (days <= 0) {
      alert('Invalid date range');
      return;
    }

    try {
      const res = await fetch('/api/leave', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ type, start_date: start, end_date: end, days, reason })
      });
      if (res.ok) {
        setShowRequestModal(false);
        fetchRequests();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const updateRequestStatus = async (id: number, status: LeaveStatus) => {
    try {
      const res = await fetch('/api/admin/approve', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ id, status })
      });
      if (res.ok) {
        fetchRequests();
        fetchUserData();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to update status');
      }
    } catch (err) {
      console.error(err);
    }
  };

  if (!token) {
    return (
      <div className="min-h-screen bg-[#F5F5F0] flex items-center justify-center p-4 font-sans">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-8 rounded-[32px] shadow-xl w-full max-w-md border border-black/5"
        >
          <div className="flex justify-center mb-6">
            <div className="w-16 h-16 bg-[#5A5A40] rounded-full flex items-center justify-center">
              <Calendar className="text-white w-8 h-8" />
            </div>
          </div>
          <h1 className="text-3xl font-serif text-center mb-2 text-[#1a1a1a]">
            {isReset ? 'Reset Password' : (isLogin ? 'Welcome Back' : 'Join the Team')}
          </h1>
          <p className="text-center text-[#5A5A40]/60 mb-8 font-serif italic">
            {isReset ? 'Use the temporary password from Admin' : (isLogin ? 'Manage your leave credits effectively' : 'Create your team member account')}
          </p>

          <form onSubmit={handleAuth} className="space-y-4">
            {!isLogin && !isReset && (
              <div>
                <label className="block text-xs uppercase tracking-widest font-semibold text-[#5A5A40] mb-1.5 ml-1">Nickname</label>
                <input 
                  type="text" 
                  required
                  className="w-full px-4 py-3 rounded-2xl bg-[#F5F5F0] border-none focus:ring-2 focus:ring-[#5A5A40] transition-all"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                />
              </div>
            )}
            <div>
              <label className="block text-xs uppercase tracking-widest font-semibold text-[#5A5A40] mb-1.5 ml-1">Email Address</label>
              <input 
                type="email" 
                required
                className="w-full px-4 py-3 rounded-2xl bg-[#F5F5F0] border-none focus:ring-2 focus:ring-[#5A5A40] transition-all"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            {isReset ? (
              <>
                <div>
                  <label className="block text-xs uppercase tracking-widest font-semibold text-[#5A5A40] mb-1.5 ml-1">Temporary Password</label>
                  <input 
                    type="password" 
                    required
                    className="w-full px-4 py-3 rounded-2xl bg-[#F5F5F0] border-none focus:ring-2 focus:ring-[#5A5A40] transition-all"
                    value={tempPassword}
                    onChange={(e) => setTempPassword(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-widest font-semibold text-[#5A5A40] mb-1.5 ml-1">New Password</label>
                  <input 
                    type="password" 
                    required
                    className="w-full px-4 py-3 rounded-2xl bg-[#F5F5F0] border-none focus:ring-2 focus:ring-[#5A5A40] transition-all"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </div>
              </>
            ) : (
              <div>
                <label className="block text-xs uppercase tracking-widest font-semibold text-[#5A5A40] mb-1.5 ml-1">Password</label>
                <input 
                  type="password" 
                  required
                  className="w-full px-4 py-3 rounded-2xl bg-[#F5F5F0] border-none focus:ring-2 focus:ring-[#5A5A40] transition-all"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            )}
            
            {error && <p className={cn("text-sm text-center italic", error.includes('updated') ? "text-emerald-600" : "text-red-500")}>{error}</p>}

            <button 
              disabled={loading}
              className="w-full bg-[#5A5A40] text-white py-4 rounded-full font-serif text-lg hover:bg-[#4a4a35] transition-colors shadow-lg shadow-[#5A5A40]/20 disabled:opacity-50 mt-4"
            >
              {loading ? 'Processing...' : (isReset ? 'Update Password' : (isLogin ? 'Sign In' : 'Create Account'))}
            </button>
          </form>

          <div className="mt-6 flex flex-col gap-3 text-center">
            {!isReset && (
              <button 
                onClick={() => setIsLogin(!isLogin)}
                className="text-[#5A5A40] text-sm font-medium hover:underline underline-offset-4"
              >
                {isLogin ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
              </button>
            )}
            <button 
              onClick={() => {
                setIsReset(!isReset);
                setIsLogin(true);
                setError('');
              }}
              className="text-[#5A5A40]/60 text-xs font-medium hover:underline underline-offset-4"
            >
              {isReset ? "Back to Login" : "Forgot Password? Reset with Temp Pass"}
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  const handleUpdateCredits = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingUser) return;
    const formData = new FormData(e.currentTarget);
    const vl = parseFloat(formData.get('vl_credits') as string);
    const sl = parseFloat(formData.get('sl_credits') as string);

    try {
      const res = await fetch('/api/admin/update-credits', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ id: editingUser.id, vl_credits: vl, sl_credits: sl })
      });
      if (res.ok) {
        setEditingUser(null);
        fetchTeamUsers();
        if (editingUser.id === user?.id) fetchUserData();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to update credits');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdateUserDetails = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingDetails) return;
    const formData = new FormData(e.currentTarget);
    const email = formData.get('email') as string;
    const nickname = formData.get('nickname') as string;

    try {
      const res = await fetch('/api/admin/update-user', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ id: editingDetails.id, email, nickname })
      });
      if (res.ok) {
        setEditingDetails(null);
        fetchTeamUsers();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to update user');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteUser = async (id: number) => {
    try {
      const res = await fetch('/api/admin/delete-user', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ id })
      });
      if (res.ok) {
        setDeletingUser(null);
        fetchTeamUsers();
        fetchRequests();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to delete user');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleResetPassword = async (id: number, email: string) => {
    try {
      const res = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ id })
      });
      if (res.ok) {
        const data = await res.json();
        setResetInfo({ email, pass: data.tempPassword });
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to reset password');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteRequest = async (id: number) => {
    try {
      const res = await fetch('/api/admin/delete-request', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ id })
      });
      if (res.ok) {
        setDeletingRequest(null);
        fetchRequests();
        fetchTeamUsers();
        fetchUserData();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to delete request');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleResetRequest = async (id: number) => {
    try {
      const res = await fetch('/api/admin/reset-request', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ id })
      });
      if (res.ok) {
        setResettingRequest(null);
        fetchRequests();
        fetchTeamUsers();
        fetchUserData();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to reset request');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const res = await fetch('/api/admin/download-db', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `leave_tracker_backup_${format(new Date(), 'yyyy-MM-dd')}.db`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      } else {
        alert('Failed to download backup');
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F0] font-sans text-[#1a1a1a]">
      {/* Navigation */}
      <nav className="bg-white border-b border-black/5 px-6 py-4 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#5A5A40] rounded-xl flex items-center justify-center">
            <Calendar className="text-white w-5 h-5" />
          </div>
          <div>
            <h2 className="font-serif text-xl leading-none">Leave Tracker</h2>
            <p className="text-[10px] uppercase tracking-widest text-[#5A5A40]/60 font-bold mt-1">
              {user?.role === 'admin' ? 'Management Console' : 'Team Portal'}
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-6">
          <div className="hidden md:flex items-center gap-2 text-sm font-medium text-[#5A5A40]">
            <User className="w-4 h-4" />
            {user?.email}
          </div>
          <button 
            onClick={handleLogout}
            className="p-2 hover:bg-red-50 text-red-500 rounded-full transition-colors"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </nav>

      <main className="max-w-6xl mx-auto p-6 md:p-10">
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div>
            <h1 className="text-4xl md:text-5xl font-serif mb-2">
              {user?.role === 'admin' ? (
                <>Hello <span className="italic text-[#5A5A40]">Admin!</span></>
              ) : (
                <>Hello, <span className="italic">{user?.nickname || user?.email.split('@')[0]}</span></>
              )}
            </h1>
            <p className="text-[#5A5A40]/60 font-serif italic text-lg">
              {user?.role === 'admin' 
                ? "Review and manage your team's leave requests." 
                : "Check your credits and plan your next time off."}
            </p>
            <p className="text-[10px] uppercase tracking-widest text-[#5A5A40]/40 font-bold mt-2">
              Credits as of {format(new Date(), 'MMMM d, yyyy')}
            </p>
          </div>
          {user?.role === 'analyst' && (
            <button 
              onClick={() => setShowRequestModal(true)}
              className="bg-[#5A5A40] text-white px-8 py-4 rounded-full font-serif flex items-center gap-2 hover:bg-[#4a4a35] transition-all shadow-lg shadow-[#5A5A40]/20"
            >
              <Plus className="w-5 h-5" />
              Request Leave
            </button>
          )}
        </div>

        {/* Credits Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
          {user?.role === 'admin' ? (
            <>
              <motion.div 
                whileHover={{ y: -5 }}
                className="bg-white p-8 rounded-[32px] shadow-sm border border-black/5"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center">
                    <Users className="w-5 h-5" />
                  </div>
                  <span className="text-xs uppercase tracking-widest font-bold text-[#5A5A40]/60">Total Employees</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-5xl font-serif">{teamUsers.length}</span>
                  <span className="text-[#5A5A40]/40 font-serif italic">Members</span>
                </div>
                <p className="text-[10px] text-[#5A5A40]/40 mt-4 uppercase tracking-tighter">Active team size</p>
              </motion.div>

              <motion.div 
                whileHover={{ y: -5 }}
                className="bg-white p-8 rounded-[32px] shadow-sm border border-black/5"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center">
                    <Clock className="w-5 h-5" />
                  </div>
                  <span className="text-xs uppercase tracking-widest font-bold text-[#5A5A40]/60">Pending Requests</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-5xl font-serif">
                    {requests.filter(r => r.status === 'pending').length}
                  </span>
                  <span className="text-[#5A5A40]/40 font-serif italic">Awaiting</span>
                </div>
                <p className="text-[10px] text-[#5A5A40]/40 mt-4 uppercase tracking-tighter">Requires action</p>
              </motion.div>
            </>
          ) : (
            <>
              <motion.div 
                whileHover={{ y: -5 }}
                className="bg-white p-8 rounded-[32px] shadow-sm border border-black/5"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center">
                    <Briefcase className="w-5 h-5" />
                  </div>
                  <span className="text-xs uppercase tracking-widest font-bold text-[#5A5A40]/60">Vacation Leave</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-5xl font-serif">{(user?.vl_credits ?? 0).toFixed(2)}</span>
                  <span className="text-[#5A5A40]/40 font-serif italic">Credits</span>
                </div>
                <p className="text-[10px] text-[#5A5A40]/40 mt-4 uppercase tracking-tighter">Accrual: 1.25 / Month</p>
              </motion.div>

              <motion.div 
                whileHover={{ y: -5 }}
                className="bg-white p-8 rounded-[32px] shadow-sm border border-black/5"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center">
                    <Clock className="w-5 h-5" />
                  </div>
                  <span className="text-xs uppercase tracking-widest font-bold text-[#5A5A40]/60">Sick Leave</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-5xl font-serif">{(user?.sl_credits ?? 0).toFixed(2)}</span>
                  <span className="text-[#5A5A40]/40 font-serif italic">Credits</span>
                </div>
                <p className="text-[10px] text-[#5A5A40]/40 mt-4 uppercase tracking-tighter">Accrual: 0.58 / Month</p>
              </motion.div>
            </>
          )}

          <motion.div 
            whileHover={{ y: -5 }}
            className="bg-[#5A5A40] p-8 rounded-[32px] shadow-lg shadow-[#5A5A40]/20 text-white"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-white/10 text-white rounded-full flex items-center justify-center">
                <LayoutDashboard className="w-5 h-5" />
              </div>
              <span className="text-xs uppercase tracking-widest font-bold text-white/60">
                {user?.role === 'admin' ? 'Total Entries' : 'Total Requests'}
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-5xl font-serif">{requests.length}</span>
              <span className="text-white/40 font-serif italic">Entries</span>
            </div>
            <p className="text-[10px] text-white/40 mt-4 uppercase tracking-tighter">Updated just now</p>
          </motion.div>
        </div>

        {/* Team Management (Admin Only) */}
        {user?.role === 'admin' && (
          <div className="bg-white rounded-[32px] shadow-sm border border-black/5 overflow-hidden mb-12">
        <div className="px-8 py-6 border-b border-black/5 flex items-center justify-between">
          <h3 className="font-serif text-2xl">Team Management</h3>
          <div className="flex items-center gap-4">
            <button 
              onClick={handleDownloadBackup}
              className="flex items-center gap-2 px-4 py-2 bg-[#5A5A40]/10 text-[#5A5A40] rounded-xl hover:bg-[#5A5A40]/20 transition-all text-xs font-bold uppercase tracking-widest"
              title="Download Database Backup"
            >
              <Download className="w-4 h-4" />
              Backup DB
            </button>
            <div className="flex items-center gap-2 text-[#5A5A40]/60">
              <Users className="w-4 h-4" />
              <span className="text-xs font-medium uppercase tracking-widest">User Credits</span>
            </div>
          </div>
        </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-[#F5F5F0]/50">
                    <th className="px-8 py-4 text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60">Employee</th>
                    <th className="px-8 py-4 text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60">VL Credits</th>
                    <th className="px-8 py-4 text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60">SL Credits</th>
                    <th className="px-8 py-4 text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {teamUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-[#F5F5F0]/20 transition-colors">
                      <td className="px-8 py-6">
                        <div className="font-medium text-sm">{u.nickname || u.email.split('@')[0]}</div>
                        <div className="text-[10px] text-[#5A5A40]/40">{u.email}</div>
                      </td>
                      <td className="px-8 py-6 font-serif text-lg">{u.vl_credits.toFixed(2)}</td>
                      <td className="px-8 py-6 font-serif text-lg">{u.sl_credits.toFixed(2)}</td>
                      <td className="px-8 py-6">
                        <div className="flex items-center gap-4">
                          <button 
                            onClick={() => setEditingUser(u)}
                            className="text-xs font-bold uppercase tracking-widest text-[#5A5A40] hover:underline"
                          >
                            Credits
                          </button>
                          <button 
                            onClick={() => setEditingDetails(u)}
                            className="text-xs font-bold uppercase tracking-widest text-[#5A5A40] hover:underline"
                          >
                            Edit
                          </button>
                          <button 
                            onClick={() => handleResetPassword(u.id, u.email)}
                            className="text-xs font-bold uppercase tracking-widest text-blue-600 hover:underline"
                          >
                            Reset Pass
                          </button>
                          <button 
                            onClick={() => setDeletingUser(u)}
                            className="text-xs font-bold uppercase tracking-widest text-red-500 hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* History / Requests Table */}
        <div className="bg-white rounded-[32px] shadow-sm border border-black/5 overflow-hidden">
          <div className="px-8 py-6 border-b border-black/5 flex items-center justify-between">
            <h3 className="font-serif text-2xl">
              {user?.role === 'admin' ? 'Pending Approval' : 'Leave History'}
            </h3>
            <div className="flex items-center gap-2 text-[#5A5A40]/60">
              <Clock className="w-4 h-4" />
              <span className="text-xs font-medium uppercase tracking-widest">Recent Activity</span>
            </div>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-[#F5F5F0]/50">
                  {user?.role === 'admin' && <th className="px-8 py-4 text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60">Employee</th>}
                  <th className="px-8 py-4 text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60">Type</th>
                  <th className="px-8 py-4 text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60">Period</th>
                  <th className="px-8 py-4 text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60">Days</th>
                  <th className="px-8 py-4 text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60">Status</th>
                  {user?.role === 'admin' && <th className="px-8 py-4 text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {requests.map((req) => (
                  <tr key={req.id} className="hover:bg-[#F5F5F0]/20 transition-colors">
                    {user?.role === 'admin' && (
                      <td className="px-8 py-6">
                        <div className="font-medium text-sm">{req.user_email?.split('@')[0]}</div>
                        <div className="text-[10px] text-[#5A5A40]/40">{req.user_email}</div>
                      </td>
                    )}
                    <td className="px-8 py-6">
                      <span className={cn(
                        "px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest",
                        req.type === 'VL' ? "bg-emerald-50 text-emerald-600" : "bg-blue-50 text-blue-600"
                      )}>
                        {req.type === 'VL' ? 'Vacation' : 'Sick'}
                      </span>
                    </td>
                    <td className="px-8 py-6">
                      <div className="text-sm font-medium">
                        {format(parseISO(req.start_date), 'MMM d')} - {format(parseISO(req.end_date), 'MMM d, yyyy')}
                      </div>
                      <div className="text-[10px] text-[#5A5A40]/40 italic mt-1">"{req.reason}"</div>
                    </td>
                    <td className="px-8 py-6 font-serif text-lg">{req.days}</td>
                    <td className="px-8 py-6">
                      <div className={cn(
                        "flex items-center gap-2 text-xs font-bold uppercase tracking-widest",
                        req.status === 'approved' ? "text-emerald-600" : 
                        req.status === 'rejected' ? "text-red-500" : "text-amber-500"
                      )}>
                        {req.status === 'approved' ? <CheckCircle2 className="w-4 h-4" /> : 
                         req.status === 'rejected' ? <XCircle className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                        {req.status}
                      </div>
                    </td>
                    {user?.role === 'admin' && (
                      <td className="px-8 py-6">
                        <div className="flex items-center gap-2">
                          {req.status === 'pending' ? (
                            <>
                              <button 
                                onClick={() => updateRequestStatus(req.id, 'approved')}
                                className="p-2 bg-emerald-50 text-emerald-600 rounded-xl hover:bg-emerald-100 transition-colors"
                                title="Approve"
                              >
                                <CheckCircle2 className="w-5 h-5" />
                              </button>
                              <button 
                                onClick={() => updateRequestStatus(req.id, 'rejected')}
                                className="p-2 bg-red-50 text-red-500 rounded-xl hover:bg-red-100 transition-colors"
                                title="Reject"
                              >
                                <XCircle className="w-5 h-5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <span className="text-[10px] text-[#5A5A40]/40 uppercase tracking-widest font-bold">Processed</span>
                              <button 
                                onClick={() => setResettingRequest(req)}
                                className="p-2 bg-blue-50 text-blue-600 rounded-xl hover:bg-blue-100 transition-colors"
                                title="Reset to Pending"
                              >
                                <RotateCcw className="w-5 h-5" />
                              </button>
                            </>
                          )}
                          <button 
                            onClick={() => setDeletingRequest(req)}
                            className="p-2 bg-gray-50 text-gray-400 rounded-xl hover:bg-gray-100 transition-colors"
                            title="Delete Entry"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {requests.length === 0 && (
                  <tr>
                    <td colSpan={user?.role === 'admin' ? 6 : 4} className="px-8 py-20 text-center">
                      <div className="flex flex-col items-center gap-3 opacity-20">
                        <Calendar className="w-12 h-12" />
                        <p className="font-serif italic text-xl">No leave requests found</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Delete User Confirmation Modal */}
      <AnimatePresence>
        {deletingUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeletingUser(null)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-[32px] shadow-2xl w-full max-w-md relative z-10 overflow-hidden"
            >
              <div className="bg-red-500 p-8 text-white">
                <h3 className="text-2xl font-serif">Remove User?</h3>
                <p className="text-white/60 font-serif italic text-sm">This action cannot be undone.</p>
              </div>
              <div className="p-8 space-y-6">
                <p className="text-[#5A5A40] text-sm leading-relaxed">
                  Are you sure you want to remove <span className="font-bold">{deletingUser.email}</span>? 
                  All their leave requests and data will be permanently deleted.
                </p>
                <div className="flex gap-4">
                  <button 
                    onClick={() => setDeletingUser(null)}
                    className="flex-1 px-6 py-4 rounded-full font-serif text-[#5A5A40] border border-[#5A5A40]/20 hover:bg-[#F5F5F0] transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={() => handleDeleteUser(deletingUser.id)}
                    className="flex-1 px-6 py-4 rounded-full font-serif bg-red-500 text-white hover:bg-red-600 transition-all shadow-lg shadow-red-500/20"
                  >
                    Remove
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Request Confirmation Modal */}
      <AnimatePresence>
        {deletingRequest && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeletingRequest(null)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-[32px] shadow-2xl w-full max-w-md relative z-10 overflow-hidden"
            >
              <div className="bg-red-500 p-8 text-white">
                <h3 className="text-2xl font-serif">Delete Entry?</h3>
                <p className="text-white/60 font-serif italic text-sm">Permanent removal of leave record.</p>
              </div>
              <div className="p-8 space-y-6">
                <p className="text-[#5A5A40] text-sm leading-relaxed">
                  Are you sure you want to remove this leave entry? 
                  {deletingRequest.status === 'approved' && (
                    <span className="block mt-2 font-bold text-emerald-600">
                      Note: Credits will be automatically refunded to the employee.
                    </span>
                  )}
                </p>
                <div className="flex gap-4">
                  <button 
                    onClick={() => setDeletingRequest(null)}
                    className="flex-1 px-6 py-4 rounded-full font-serif text-[#5A5A40] border border-[#5A5A40]/20 hover:bg-[#F5F5F0] transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={() => handleDeleteRequest(deletingRequest.id)}
                    className="flex-1 px-6 py-4 rounded-full font-serif bg-red-500 text-white hover:bg-red-600 transition-all shadow-lg shadow-red-500/20"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Reset Request Confirmation Modal */}
      <AnimatePresence>
        {resettingRequest && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setResettingRequest(null)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-[32px] shadow-2xl w-full max-w-md relative z-10 overflow-hidden"
            >
              <div className="bg-blue-500 p-8 text-white">
                <h3 className="text-2xl font-serif">Reset Request?</h3>
                <p className="text-white/60 font-serif italic text-sm">Move back to pending status.</p>
              </div>
              <div className="p-8 space-y-6">
                <p className="text-[#5A5A40] text-sm leading-relaxed">
                  Are you sure you want to move this request back to pending?
                  {resettingRequest.status === 'approved' && (
                    <span className="block mt-2 font-bold text-emerald-600">
                      Note: Credits will be automatically refunded to the employee.
                    </span>
                  )}
                </p>
                <div className="flex gap-4">
                  <button 
                    onClick={() => setResettingRequest(null)}
                    className="flex-1 px-6 py-4 rounded-full font-serif text-[#5A5A40] border border-[#5A5A40]/20 hover:bg-[#F5F5F0] transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={() => handleResetRequest(resettingRequest.id)}
                    className="flex-1 px-6 py-4 rounded-full font-serif bg-blue-500 text-white hover:bg-blue-600 transition-all shadow-lg shadow-blue-500/20"
                  >
                    Reset
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Reset Password Info Modal */}
      <AnimatePresence>
        {resetInfo && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setResetInfo(null)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-[32px] shadow-2xl w-full max-w-md relative z-10 overflow-hidden"
            >
              <div className="bg-blue-600 p-8 text-white">
                <h3 className="text-2xl font-serif">Password Reset</h3>
                <p className="text-white/60 font-serif italic text-sm">A temporary password has been generated.</p>
              </div>
              <div className="p-8 space-y-6">
                <div className="bg-blue-50 p-4 rounded-2xl border border-blue-100">
                  <p className="text-xs text-blue-600 uppercase tracking-widest font-bold mb-2">Temporary Password for {resetInfo.email}</p>
                  <p className="text-2xl font-mono font-bold text-blue-900 select-all">{resetInfo.pass}</p>
                </div>
                <p className="text-sm text-[#5A5A40]/60 italic">
                  Please manually send this temporary password to the user. They should change it after logging in.
                </p>
                <button 
                  onClick={() => setResetInfo(null)}
                  className="w-full px-6 py-4 rounded-full font-serif bg-blue-600 text-white hover:bg-blue-700 transition-all"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit User Details Modal */}
      <AnimatePresence>
        {editingDetails && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingDetails(null)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-[32px] shadow-2xl w-full max-w-md relative z-10 overflow-hidden"
            >
              <div className="bg-[#5A5A40] p-8 text-white">
                <h3 className="text-2xl font-serif">Edit User Details</h3>
                <p className="text-white/60 font-serif italic text-sm">Update profile information</p>
              </div>
              
              <form onSubmit={handleUpdateUserDetails} className="p-8 space-y-6">
                <div className="space-y-4">
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60 mb-2">Email Address</label>
                    <input 
                      type="email"
                      name="email"
                      required
                      defaultValue={editingDetails.email}
                      className="w-full px-4 py-3 rounded-2xl bg-[#F5F5F0] border-none focus:ring-2 focus:ring-[#5A5A40] transition-all text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60 mb-2">Nickname</label>
                    <input 
                      type="text"
                      name="nickname"
                      required
                      defaultValue={editingDetails.nickname}
                      className="w-full px-4 py-3 rounded-2xl bg-[#F5F5F0] border-none focus:ring-2 focus:ring-[#5A5A40] transition-all text-sm"
                    />
                  </div>
                </div>

                <div className="flex gap-4 pt-4">
                  <button 
                    type="button"
                    onClick={() => setEditingDetails(null)}
                    className="flex-1 px-6 py-4 rounded-full font-serif text-[#5A5A40] border border-[#5A5A40]/20 hover:bg-[#F5F5F0] transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 px-6 py-4 rounded-full font-serif bg-[#5A5A40] text-white hover:bg-[#4a4a35] transition-all shadow-lg shadow-[#5A5A40]/20"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Credits Modal */}
      <AnimatePresence>
        {editingUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingUser(null)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-[32px] shadow-2xl w-full max-w-md relative z-10 overflow-hidden"
            >
              <div className="bg-[#5A5A40] p-8 text-white">
                <h3 className="text-2xl font-serif">Adjust Credits</h3>
                <p className="text-white/60 font-serif italic text-sm">Editing: {editingUser.email}</p>
              </div>
              
              <form onSubmit={handleUpdateCredits} className="p-8 space-y-6">
                <div className="space-y-4">
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60 mb-2">Vacation Leave Credits</label>
                    <input 
                      type="number"
                      step="0.01"
                      name="vl_credits"
                      defaultValue={editingUser.vl_credits}
                      className="w-full px-4 py-3 rounded-2xl bg-[#F5F5F0] border-none focus:ring-2 focus:ring-[#5A5A40] transition-all text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60 mb-2">Sick Leave Credits</label>
                    <input 
                      type="number"
                      step="0.01"
                      name="sl_credits"
                      defaultValue={editingUser.sl_credits}
                      className="w-full px-4 py-3 rounded-2xl bg-[#F5F5F0] border-none focus:ring-2 focus:ring-[#5A5A40] transition-all text-sm"
                    />
                  </div>
                </div>

                <div className="flex gap-4 pt-4">
                  <button 
                    type="button"
                    onClick={() => setEditingUser(null)}
                    className="flex-1 px-6 py-4 rounded-full font-serif text-[#5A5A40] border border-[#5A5A40]/20 hover:bg-[#F5F5F0] transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 px-6 py-4 rounded-full font-serif bg-[#5A5A40] text-white hover:bg-[#4a4a35] transition-all shadow-lg shadow-[#5A5A40]/20"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Request Modal */}
      <AnimatePresence>
        {showRequestModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowRequestModal(false)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-[32px] shadow-2xl w-full max-w-lg relative z-10 overflow-hidden"
            >
              <div className="bg-[#5A5A40] p-8 text-white">
                <h3 className="text-3xl font-serif">Request Time Off</h3>
                <p className="text-white/60 font-serif italic">Fill in the details for your leave request</p>
              </div>
              
              <form onSubmit={submitLeave} className="p-8 space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60 mb-2">Leave Type</label>
                    <select 
                      name="type"
                      className="w-full px-4 py-3 rounded-2xl bg-[#F5F5F0] border-none focus:ring-2 focus:ring-[#5A5A40] transition-all text-sm"
                    >
                      <option value="VL">Vacation Leave</option>
                      <option value="SL">Sick Leave</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60 mb-2">Reason</label>
                    <input 
                      name="reason"
                      required
                      placeholder="e.g. Family vacation"
                      className="w-full px-4 py-3 rounded-2xl bg-[#F5F5F0] border-none focus:ring-2 focus:ring-[#5A5A40] transition-all text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60 mb-2">Start Date</label>
                    <input 
                      type="date"
                      name="start_date"
                      required
                      className="w-full px-4 py-3 rounded-2xl bg-[#F5F5F0] border-none focus:ring-2 focus:ring-[#5A5A40] transition-all text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/60 mb-2">End Date</label>
                    <input 
                      type="date"
                      name="end_date"
                      required
                      className="w-full px-4 py-3 rounded-2xl bg-[#F5F5F0] border-none focus:ring-2 focus:ring-[#5A5A40] transition-all text-sm"
                    />
                  </div>
                </div>

                <div className="flex gap-4 pt-4">
                  <button 
                    type="button"
                    onClick={() => setShowRequestModal(false)}
                    className="flex-1 px-6 py-4 rounded-full font-serif text-[#5A5A40] border border-[#5A5A40]/20 hover:bg-[#F5F5F0] transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 px-6 py-4 rounded-full font-serif bg-[#5A5A40] text-white hover:bg-[#4a4a35] transition-all shadow-lg shadow-[#5A5A40]/20"
                  >
                    Submit Request
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
