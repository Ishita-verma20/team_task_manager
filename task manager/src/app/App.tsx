import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  FolderKanban,
  LayoutDashboard,
  Loader2,
  LogOut,
  Plus,
  Shield,
  Users,
} from 'lucide-react';

type Role = 'admin' | 'member';
type Status = 'todo' | 'inprogress' | 'done';

type User = { id: string; name: string; email: string; role: Role };
type Project = { id: string; name: string; description: string; dueDate: string | null; memberIds: string[] };
type Task = {
  id: string;
  title: string;
  description: string;
  status: Status;
  priority: 'low' | 'medium' | 'high';
  projectId: string;
  assigneeId: string;
  dueDate: string | null;
};
type DashboardData = {
  stats: { totalTasks: number; completed: number; inProgress: number; overdue: number; projects: number };
  overdueTasks: Task[];
};

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

async function api<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'Request failed' }));
    throw new Error(error.message || 'Request failed');
  }
  return response.json();
}

const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'team', label: 'Team', icon: Users },
] as const;

const inputClassName =
  'w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2.5 text-sm text-slate-700 shadow-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100';

const panelClassName = 'rounded-2xl border border-slate-200 bg-white/80 p-5 shadow-sm backdrop-blur-sm';

const getPriorityClass = (priority: Task['priority']) => {
  if (priority === 'high') return 'bg-rose-100 text-rose-700';
  if (priority === 'medium') return 'bg-amber-100 text-amber-700';
  return 'bg-emerald-100 text-emerald-700';
};

const getStatusClass = (status: Status) => {
  if (status === 'done') return 'bg-emerald-100 text-emerald-700';
  if (status === 'inprogress') return 'bg-sky-100 text-sky-700';
  return 'bg-slate-100 text-slate-700';
};

export default function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('tm_token'));
  const [user, setUser] = useState<User | null>(() => {
    const raw = localStorage.getItem('tm_user');
    return raw ? (JSON.parse(raw) as User) : null;
  });
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [page, setPage] = useState<(typeof navItems)[number]['id']>('dashboard');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);

  const [projectForm, setProjectForm] = useState({ name: '', description: '', dueDate: '' });
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    projectId: '',
    assigneeId: '',
    priority: 'medium',
    dueDate: '',
  });

  const memberLookup = useMemo(() => Object.fromEntries(users.map((u) => [u.id, u.name])), [users]);
  const projectLookup = useMemo(() => Object.fromEntries(projects.map((p) => [p.id, p.name])), [projects]);

  const refreshData = async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const [dashboardData, usersData, projectsData, tasksData] = await Promise.all([
        api<DashboardData>('/api/dashboard', {}, token),
        api<User[]>('/api/users', {}, token),
        api<Project[]>('/api/projects', {}, token),
        api<Task[]>('/api/tasks', {}, token),
      ]);
      setDashboard(dashboardData);
      setUsers(usersData);
      setProjects(projectsData);
      setTasks(tasksData);
      if (!taskForm.projectId && projectsData[0]) {
        setTaskForm((prev) => ({ ...prev, projectId: projectsData[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshData();
  }, [token]);

  const handleAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const payload = {
      name: String(formData.get('name') || ''),
      email: String(formData.get('email') || ''),
      password: String(formData.get('password') || ''),
      role: String(formData.get('role') || 'member'),
    };
    setAuthLoading(true);
    setAuthError('');
    try {
      const path = authMode === 'login' ? '/api/auth/login' : '/api/auth/signup';
      const response = await api<{ token: string; user: User }>(
        path,
        { method: 'POST', body: JSON.stringify(payload) }
      );
      localStorage.setItem('tm_token', response.token);
      localStorage.setItem('tm_user', JSON.stringify(response.user));
      setToken(response.token);
      setUser(response.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('tm_token');
    localStorage.removeItem('tm_user');
    setToken(null);
    setUser(null);
    setTasks([]);
    setProjects([]);
    setUsers([]);
  };

  const addProject = async (event: FormEvent) => {
    event.preventDefault();
    if (!token) return;
    try {
      await api(
        '/api/projects',
        {
          method: 'POST',
          body: JSON.stringify({
            ...projectForm,
            memberIds: users.map((u) => u.id),
            dueDate: projectForm.dueDate || null,
          }),
        },
        token
      );
      setProjectForm({ name: '', description: '', dueDate: '' });
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create project');
    }
  };

  const addTask = async (event: FormEvent) => {
    event.preventDefault();
    if (!token) return;
    try {
      await api(
        '/api/tasks',
        {
          method: 'POST',
          body: JSON.stringify({
            ...taskForm,
            dueDate: taskForm.dueDate || null,
          }),
        },
        token
      );
      setTaskForm((prev) => ({ ...prev, title: '', description: '', dueDate: '' }));
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task');
    }
  };

  const updateTaskStatus = async (taskId: string, status: Status) => {
    if (!token) return;
    try {
      await api(`/api/tasks/${taskId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }, token);
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task');
    }
  };

  if (!token || !user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-4">
        <div className="mx-auto mt-10 max-w-md rounded-3xl border border-white/20 bg-white/95 p-8 shadow-2xl">
          <h1 className="text-2xl font-bold text-slate-900">Team Task Manager</h1>
          <p className="mt-1 text-sm text-slate-600">Organize projects, tasks, and team progress in one place</p>
          <form onSubmit={handleAuth} className="mt-6 space-y-3">
            {authMode === 'signup' ? (
              <>
                <input name="name" placeholder="Full name" className={inputClassName} required />
                <select name="role" className={inputClassName}>
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                </select>
              </>
            ) : null}
            <input name="email" type="email" placeholder="Email" className={inputClassName} required />
            <input name="password" type="password" placeholder="Password" className={inputClassName} required />
            {authError ? <p className="text-sm text-red-600">{authError}</p> : null}
            <button
              type="submit"
              disabled={authLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 p-2.5 font-medium text-white shadow-md transition hover:from-blue-700 hover:to-indigo-700 disabled:opacity-60"
            >
              {authLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {authMode === 'login' ? 'Login' : 'Create Account'}
            </button>
          </form>
          <button className="mt-4 text-sm font-medium text-blue-600" onClick={() => setAuthMode((m) => (m === 'login' ? 'signup' : 'login'))}>
            {authMode === 'login' ? "Don't have an account? Sign up" : 'Already have an account? Login'}
          </button>
          <p className="mt-5 rounded-xl bg-slate-100 p-3 text-xs text-slate-600">
            Demo credentials: admin@taskflow.com / admin123
            <br />
            member@taskflow.com / member123
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-blue-50 to-indigo-100">
      <div className="flex min-h-screen">
        <aside className="sticky top-0 h-screen w-72 border-r border-white/50 bg-slate-950 p-5 text-white shadow-xl">
          <h2 className="mb-1 text-2xl font-bold tracking-tight">TaskFlow</h2>
          <p className="mb-5 inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-blue-100">
            {user.role}
          </p>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setPage(item.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${
                    active ? 'bg-blue-500 text-white shadow-md shadow-blue-900/40' : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
          <button
            onClick={logout}
            className="mt-8 inline-flex items-center gap-2 rounded-xl border border-red-300/25 bg-red-500/15 px-3 py-2 text-sm text-red-100 transition hover:bg-red-500/25"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </aside>

        <main className="flex-1 p-6 lg:p-8">
          <div className="mb-6 flex items-center justify-between rounded-2xl border border-white/70 bg-white/70 p-5 shadow-sm backdrop-blur-sm">
            <div>
              <h1 className="text-2xl font-bold capitalize text-slate-900">{page}</h1>
              <p className="text-sm text-slate-600">Welcome back, {user.name}</p>
            </div>
            {loading ? <Loader2 className="h-5 w-5 animate-spin text-slate-500" /> : null}
          </div>

          {error ? <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div> : null}

          {page === 'dashboard' && dashboard ? (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-5">
                {[
                  ['Total Tasks', dashboard.stats.totalTasks],
                  ['Completed', dashboard.stats.completed],
                  ['In Progress', dashboard.stats.inProgress],
                  ['Overdue', dashboard.stats.overdue],
                  ['Projects', dashboard.stats.projects],
                ].map(([label, value]) => (
                  <div key={String(label)} className="rounded-2xl border border-white/70 bg-white/80 p-4 shadow-sm backdrop-blur-sm">
                    <p className="text-sm font-medium text-slate-500">{label}</p>
                    <p className="mt-1 text-3xl font-bold text-slate-900">{value}</p>
                  </div>
                ))}
              </div>
              <div className={panelClassName}>
                <h3 className="mb-3 text-lg font-semibold text-slate-900">Overdue Tasks</h3>
                <div className="space-y-2">
                  {dashboard.overdueTasks.length ? dashboard.overdueTasks.map((task) => (
                    <div key={task.id} className="rounded-xl border border-rose-100 bg-rose-50/60 p-3">
                      <p className="font-semibold text-slate-800">{task.title}</p>
                      <p className="text-sm text-slate-600">{projectLookup[task.projectId] || 'Unknown project'}</p>
                    </div>
                  )) : <p className="text-sm text-slate-500">No overdue tasks.</p>}
                </div>
              </div>
            </div>
          ) : null}

          {page === 'projects' ? (
            <div className="space-y-5">
              {user.role === 'admin' ? (
                <form onSubmit={addProject} className={panelClassName}>
                  <h3 className="mb-3 text-lg font-semibold text-slate-900">Create Project</h3>
                  <div className="grid gap-3 md:grid-cols-3">
                    <input placeholder="Project name" className={inputClassName} value={projectForm.name} onChange={(e) => setProjectForm((p) => ({ ...p, name: e.target.value }))} required />
                    <input placeholder="Description" className={inputClassName} value={projectForm.description} onChange={(e) => setProjectForm((p) => ({ ...p, description: e.target.value }))} />
                    <input type="date" className={inputClassName} value={projectForm.dueDate} onChange={(e) => setProjectForm((p) => ({ ...p, dueDate: e.target.value }))} />
                  </div>
                  <button className="mt-3 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-md transition hover:from-blue-700 hover:to-indigo-700">
                    <Plus className="h-4 w-4" />
                    Add Project
                  </button>
                </form>
              ) : null}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {projects.map((project) => (
                  <div key={project.id} className="rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm backdrop-blur-sm">
                    <p className="text-lg font-semibold text-slate-900">{project.name}</p>
                    <p className="mt-1 text-sm text-slate-600">{project.description || 'No description'}</p>
                    <p className="mt-3 text-xs text-slate-500">Due: {project.dueDate ? new Date(project.dueDate).toLocaleDateString() : 'N/A'}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {page === 'tasks' ? (
            <div className="space-y-5">
              {user.role === 'admin' ? (
                <form onSubmit={addTask} className={panelClassName}>
                  <h3 className="mb-3 text-lg font-semibold text-slate-900">Create Task</h3>
                  <div className="grid gap-3 md:grid-cols-3">
                    <input placeholder="Task title" className={inputClassName} value={taskForm.title} onChange={(e) => setTaskForm((t) => ({ ...t, title: e.target.value }))} required />
                    <input placeholder="Description" className={inputClassName} value={taskForm.description} onChange={(e) => setTaskForm((t) => ({ ...t, description: e.target.value }))} />
                    <select className={inputClassName} value={taskForm.projectId} onChange={(e) => setTaskForm((t) => ({ ...t, projectId: e.target.value }))} required>
                      <option value="">Select project</option>
                      {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    <select className={inputClassName} value={taskForm.assigneeId} onChange={(e) => setTaskForm((t) => ({ ...t, assigneeId: e.target.value }))} required>
                      <option value="">Select assignee</option>
                      {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                    <select className={inputClassName} value={taskForm.priority} onChange={(e) => setTaskForm((t) => ({ ...t, priority: e.target.value }))}>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                    <input type="date" className={inputClassName} value={taskForm.dueDate} onChange={(e) => setTaskForm((t) => ({ ...t, dueDate: e.target.value }))} />
                  </div>
                  <button className="mt-3 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-md transition hover:from-blue-700 hover:to-indigo-700">
                    <Plus className="h-4 w-4" />
                    Add Task
                  </button>
                </form>
              ) : null}
              <div className="space-y-3">
                {tasks.map((task) => (
                  <div key={task.id} className="rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm backdrop-blur-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-slate-900">{task.title}</p>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${getPriorityClass(task.priority)}`}>
                            {task.priority}
                          </span>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${getStatusClass(task.status)}`}>
                            {task.status === 'inprogress' ? 'in progress' : task.status}
                          </span>
                        </div>
                        <p className="text-sm text-slate-600">{task.description || 'No description'}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          Project: {projectLookup[task.projectId] || 'N/A'} | Assignee: {memberLookup[task.assigneeId] || 'N/A'}
                        </p>
                      </div>
                      <select
                        value={task.status}
                        onChange={(e) => updateTaskStatus(task.id, e.target.value as Status)}
                        disabled={user.role !== 'admin' && task.assigneeId !== user.id}
                        className={`${inputClassName} min-w-36`}
                      >
                        <option value="todo">To Do</option>
                        <option value="inprogress">In Progress</option>
                        <option value="done">Done</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {page === 'team' ? (
            <div className="space-y-3">
              {users.map((member) => (
                <div key={member.id} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm backdrop-blur-sm">
                  <div>
                    <p className="font-semibold text-slate-900">{member.name}</p>
                    <p className="text-sm text-slate-500">{member.email}</p>
                  </div>
                  <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold capitalize ${member.role === 'admin' ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-700'}`}>
                    {member.role === 'admin' ? <Shield className="h-3 w-3" /> : <Users className="h-3 w-3" />}
                    {member.role}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}
